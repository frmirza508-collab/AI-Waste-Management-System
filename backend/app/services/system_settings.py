"""Runtime settings the admin can change (stored in the system_settings table, row id = 1)."""
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import SystemSetting


def get_settings_row(db: Session) -> SystemSetting:
    row = db.get(SystemSetting, 1)
    if row is None:  # first use: copy the defaults from .env
        row = SystemSetting(id=1, fill_threshold=settings.fill_threshold,
                            simulator_enabled=settings.simulator_autorun,
                            simulator_hours_per_tick=settings.simulator_hours_per_tick,
                            simulator_interval_seconds=settings.simulator_interval_seconds,
                            depot_latitude=settings.depot_latitude, depot_longitude=settings.depot_longitude)
        db.add(row)
        db.flush()
    return row


def get_threshold(db: Session) -> float:
    return get_settings_row(db).fill_threshold


def get_depot(db: Session) -> tuple[float, float]:
    row = get_settings_row(db)
    return row.depot_latitude, row.depot_longitude
