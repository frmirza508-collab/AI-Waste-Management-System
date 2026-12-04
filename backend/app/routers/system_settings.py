from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.schemas import SystemSettingsOut, SystemSettingsUpdate
from app.services.system_settings import get_settings_row
from app.services.tasks import check_thresholds

router = APIRouter(prefix="/settings", tags=["System settings"], dependencies=[Depends(require_admin)])


@router.get("", response_model=SystemSettingsOut)
def read_settings(db: Session = Depends(get_db)):
    row = get_settings_row(db)
    db.commit()
    return row


@router.put("", response_model=SystemSettingsOut)
def update_settings(data: SystemSettingsUpdate, db: Session = Depends(get_db)):
    row = get_settings_row(db)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(row, field, value)
    db.commit()
    if data.fill_threshold is not None:
        check_thresholds(db)  # a lower threshold can make more bins "full"
    db.refresh(row)
    return row
