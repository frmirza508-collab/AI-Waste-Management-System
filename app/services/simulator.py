"""Dustbin fill-level simulation. There are no physical sensors in this project:
fill percentages grow using an assumed accumulation rate (percent per simulated hour)."""
import random

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import Dustbin, DustbinStatus, FillLevelReading


def record_reading(db: Session, bin_: Dustbin, value: float) -> FillLevelReading:
    bin_.fill_percentage = round(max(0.0, min(100.0, value)), 2)
    reading = FillLevelReading(dustbin_id=bin_.id, fill_percentage=bin_.fill_percentage, is_simulated=True)
    db.add(reading)
    return reading


def tick(db: Session, hours: float = 1.0, rng: random.Random | None = None) -> tuple[int, list[str]]:
    """Advance the simulation by the given number of simulated hours."""
    rng = rng or random
    bins = db.scalars(select(Dustbin).where(Dustbin.status == DustbinStatus.active)).all()
    above = []
    for b in bins:
        growth = b.accumulation_rate * hours * rng.uniform(0.9, 1.1)
        record_reading(db, b, b.fill_percentage + growth)
        if b.fill_percentage >= settings.fill_threshold:
            above.append(b.code)
    db.commit()
    return len(bins), above
