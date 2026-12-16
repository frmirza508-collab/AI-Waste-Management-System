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
from app.models import Dustbin
from app.schemas import FillForecastOut, ForecastModelInfo, ReadingOut, SensorReadingIn
from app.services.forecast import forecast_bins
from app.services.simulator import record_reading
from app.services.tasks import check_thresholds

router = APIRouter(tags=["Sensors and fill forecast"])


def check_sensor_key(x_sensor_key: str | None = Header(default=None)):
    if not settings.sensor_api_key:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Sensor endpoint is switched off (set SENSOR_API_KEY in .env)")
    if not x_sensor_key or not secrets.compare_digest(x_sensor_key, settings.sensor_api_key):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid sensor key")


@router.post("/sensors/readings", response_model=ReadingOut, status_code=201, dependencies=[Depends(check_sensor_key)])
def receive_reading(data: SensorReadingIn, db: Session = Depends(get_db)):
    """For a real smart bin (e.g. ESP32 + ultrasonic sensor). Header: X-Sensor-Key.
    The reading is stored like a simulated one, and a full bin gets an alert and a task right away."""
    b = db.scalar(select(Dustbin).where(func.upper(Dustbin.code) == data.dustbin_code.strip().upper()))
    if b is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Dustbin not found")
    fill = data.fill_percentage
    if fill is None:
        if data.distance_cm is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Send fill_percentage or distance_cm")
        fill = fill_from_distance(data.distance_cm, b.capacity_litres)
    extra = data.model_dump(exclude={"dustbin_code", "fill_percentage"})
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
