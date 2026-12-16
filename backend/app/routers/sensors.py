"""Smart-bin sensor data: ingestion from a device, and the ML fill-level forecast."""
import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database import get_db
from app.deps import require_admin
from app.ml.fill_forecast import FORECAST_NOTE, FillForecastModel, train_forecast_and_save
from app.ml.sensor_generator import TARGET_FILL, fill_from_distance
from app.models import Alert, AlertType, Dustbin
from app.schemas import (
    FillForecastOut, ForecastModelInfo, ReadingOut, SensorReadingIn, SensorRegisterIn, SensorRegisterOut,
)
from app.services.forecast import forecast_bins
from app.services.simulator import record_reading
from app.services.tasks import check_thresholds

router = APIRouter(tags=["Sensors and fill forecast"])


def check_sensor_key(x_sensor_key: str | None = Header(default=None)):
    if not settings.sensor_api_key:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Sensor endpoint is switched off (set SENSOR_API_KEY in .env)")
    if not x_sensor_key or not secrets.compare_digest(x_sensor_key, settings.sensor_api_key):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid sensor key")


MOVE_DEG = 0.0002  # ~20 m: smaller GPS changes are treated as noise


def _next_code(db: Session) -> str:
    n = db.scalar(select(func.count(Dustbin.id))) + 1
    while db.scalar(select(Dustbin.id).where(Dustbin.code == f"BIN-{n:03d}")) is not None:
        n += 1
    return f"BIN-{n:03d}"


def _update_position(b: Dustbin, lat: float | None, lng: float | None):
    if lat is None or lng is None:
        return
    if b.latitude is None or b.longitude is None or abs(b.latitude - lat) > MOVE_DEG or abs(b.longitude - lng) > MOVE_DEG:
        b.latitude, b.longitude = round(lat, 6), round(lng, 6)


def register_device(db: Session, device_id: str, lat: float, lng: float, location: str | None = None,
                    capacity: float | None = None, waste_type: str | None = None) -> tuple[Dustbin, bool]:
    """Find the dustbin of this device, or add it as a new active dustbin at the GPS position."""
    b = db.scalar(select(Dustbin).where(Dustbin.device_id == device_id))
    if b is not None:
        _update_position(b, lat, lng)
        return b, False
    b = Dustbin(
        code=_next_code(db), device_id=device_id,
        location=location or f"Sensor {device_id} ({lat:.5f}, {lng:.5f})",
        latitude=round(lat, 6), longitude=round(lng, 6),
        capacity_litres=capacity or 120, waste_type=waste_type or "General waste",
        accumulation_rate=0,  # not simulated: fill comes from the sensor
    )
    db.add(b)
    db.flush()
    db.add(Alert(type=AlertType.system, severity="info", dustbin_id=b.id,
                 title=f"New dustbin {b.code} added by a sensor",
                 message=f"Device {device_id} registered itself at {lat:.5f}, {lng:.5f}. "
                         "Check the location name and capacity on the Dustbins page."))
    record_reading(db, b, 0.0, simulated=False)
    return b, True


@router.post("/sensors/register", response_model=SensorRegisterOut, dependencies=[Depends(check_sensor_key)])
def register(data: SensorRegisterIn, db: Session = Depends(get_db)):
    """Called by a smart bin when it boots (header X-Sensor-Key). The first call adds the dustbin
    automatically at the GPS position; later calls return the same dustbin and update its position."""
    b, created = register_device(db, data.device_id, data.latitude, data.longitude, data.location,
                                 data.capacity_litres, data.waste_type)
    db.commit()
    return SensorRegisterOut(dustbin_id=b.id, code=b.code, created=created)


@router.post("/sensors/readings", response_model=ReadingOut, status_code=201, dependencies=[Depends(check_sensor_key)])
def receive_reading(data: SensorReadingIn, db: Session = Depends(get_db)):
    """For a real smart bin (e.g. ESP32 + ultrasonic sensor + GPS module). Header: X-Sensor-Key.
    Identify the bin by device_id or dustbin_code. An unknown device_id with latitude/longitude registers itself.
    A full bin gets an alert and a task right away."""
    b = None
    if data.device_id:
        b = db.scalar(select(Dustbin).where(Dustbin.device_id == data.device_id))
        if b is None and data.dustbin_code is None:
            if data.latitude is None or data.longitude is None:
                raise HTTPException(status.HTTP_404_NOT_FOUND,
                                    "Unknown device: send latitude and longitude to register it")
            b, _ = register_device(db, data.device_id, data.latitude, data.longitude)
    if b is None and data.dustbin_code:
        b = db.scalar(select(Dustbin).where(func.upper(Dustbin.code) == data.dustbin_code.strip().upper()))
        if b is not None and data.device_id and b.device_id is None:
            b.device_id = data.device_id  # link an existing bin to its device
    if b is None:
        if not data.device_id and not data.dustbin_code:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Send device_id or dustbin_code")
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dustbin not found")
    _update_position(b, data.latitude, data.longitude)
    fill = data.fill_percentage
    if fill is None:
        if data.distance_cm is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Send fill_percentage or distance_cm")
        fill = fill_from_distance(data.distance_cm, b.capacity_litres)
    extra = data.model_dump(exclude={"dustbin_code", "device_id", "latitude", "longitude", "fill_percentage"})
    reading = record_reading(db, b, fill, simulated=False, sensors=extra)
    db.commit()
    check_thresholds(db)
    db.refresh(reading)
    return reading


@router.get("/fill-levels/forecast", response_model=FillForecastOut, dependencies=[Depends(require_admin)])
def forecast(db: Session = Depends(get_db)):
    """Predicted hours until each active bin reaches 80% (Random Forest on synthetic sensor data).
    With the simulator, hours are simulated hours."""
    return FillForecastOut(target_fill=TARGET_FILL, note=FORECAST_NOTE, items=forecast_bins(db))


@router.get("/fill-levels/forecast/model", response_model=ForecastModelInfo, dependencies=[Depends(require_admin)])
def forecast_model_info():
    return FillForecastModel.get().info


@router.post("/fill-levels/forecast/model/retrain", response_model=ForecastModelInfo,
             dependencies=[Depends(require_admin)])
def retrain_forecast(bins: int = Query(500, ge=20, le=2000), days: int = Query(10, ge=3, le=30)):
    """Regenerate the synthetic sensor dataset and retrain (takes up to a minute)."""
    return train_forecast_and_save(bins=bins, days=days)
