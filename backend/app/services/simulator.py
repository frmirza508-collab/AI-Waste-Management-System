"""Dustbin fill-level simulation. There are no physical sensors in this project:
fill percentages grow using an assumed accumulation rate (percent per simulated hour), and the other
sensor values (ultrasonic distance, weight, temperature, humidity, gas, battery) are simulated from the fill level
with the same formulas as the synthetic sensor dataset (app/ml/sensor_generator.py)."""
import random
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ml.sensor_generator import sensor_values
from app.models import Dustbin, DustbinStatus, FillLevelReading
from app.services.system_settings import get_threshold

SENSOR_FIELDS = ("distance_cm", "weight_kg", "temperature_c", "humidity_pct", "gas_ppm", "battery_pct")


def record_reading(db: Session, bin_: Dustbin, value: float, simulated: bool = True,
                   sensors: dict | None = None) -> FillLevelReading:
    bin_.fill_percentage = round(max(0.0, min(100.0, value)), 2)
    extra = {k: v for k, v in (sensors or {}).items() if k in SENSOR_FIELDS}
    reading = FillLevelReading(dustbin_id=bin_.id, fill_percentage=bin_.fill_percentage, is_simulated=simulated,
                               **extra)
    db.add(reading)
    return reading


def _last_battery(db: Session, bin_id: int) -> float:
    last = db.scalar(select(FillLevelReading.battery_pct).where(
        FillLevelReading.dustbin_id == bin_id, FillLevelReading.battery_pct.is_not(None))
        .order_by(FillLevelReading.id.desc()).limit(1))
    return 100.0 if last is None else last


def simulated_sensors(db: Session, b: Dustbin, rng) -> dict:
    hours_since_collection = b.fill_percentage / max(b.accumulation_rate, 0.1)  # rough estimate
    s = sensor_values(b.fill_percentage, b.capacity_litres, b.waste_type, datetime.now().hour,
                      hours_since_collection, rng)
    battery = _last_battery(db, b.id) - rng.uniform(0.02, 0.06)
    s["battery_pct"] = round(100.0 if battery < 15 else battery, 1)
    return s


def tick(db: Session, hours: float = 1.0, rng: random.Random | None = None) -> tuple[int, list[str]]:
    """Advance the simulation by the given number of simulated hours."""
    rng = rng or random
    threshold = get_threshold(db)
    # bins with a sensor device report real readings, so the simulator leaves them alone
    bins = db.scalars(select(Dustbin).where(Dustbin.status == DustbinStatus.active, Dustbin.device_id.is_(None))).all()
    above = []
    for b in bins:
        growth = b.accumulation_rate * hours * rng.uniform(0.9, 1.1)
        b.fill_percentage = round(max(0.0, min(100.0, b.fill_percentage + growth)), 2)
        record_reading(db, b, b.fill_percentage, sensors=simulated_sensors(db, b, rng))
        if b.fill_percentage >= threshold:
            above.append(b.code)
    db.commit()
    from app.services.tasks import check_thresholds  # avoid import cycle
    check_thresholds(db)  # alerts + pending tasks for full bins
    return len(bins), above
