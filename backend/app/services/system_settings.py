"""Runtime settings the admin can change. For now they come from .env (Phase 6 moves them to the DB)."""
from sqlalchemy.orm import Session

from app.core.config import settings


def get_threshold(db: Session) -> float:
    return settings.fill_threshold
