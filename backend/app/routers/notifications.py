from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import Alert, AlertType
from app.schemas import AlertOut, Message, UnreadCount

router = APIRouter(prefix="/notifications", tags=["Notifications"], dependencies=[Depends(require_admin)])


@router.get("", response_model=list[AlertOut])
def list_alerts(unread_only: bool = False, type_: AlertType | None = Query(None, alias="type"),
                limit: int = Query(100, ge=1, le=500), db: Session = Depends(get_db)):
    q = select(Alert).order_by(Alert.created_at.desc(), Alert.id.desc()).limit(limit)
    if unread_only:
        q = q.where(Alert.is_read.is_(False))
    if type_:
        q = q.where(Alert.type == type_)
    return db.scalars(q).all()


@router.get("/unread-count", response_model=UnreadCount)
def unread_count(db: Session = Depends(get_db)):
    return UnreadCount(unread=db.scalar(select(func.count()).select_from(Alert).where(Alert.is_read.is_(False))))


@router.post("/{alert_id}/read", response_model=AlertOut)
def mark_read(alert_id: int, db: Session = Depends(get_db)):
    a = db.get(Alert, alert_id)
    if a is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Notification not found")
    a.is_read = True
    db.commit()
    return a


@router.post("/read-all", response_model=Message)
def mark_all_read(db: Session = Depends(get_db)):
    db.execute(update(Alert).where(Alert.is_read.is_(False)).values(is_read=True))
    db.commit()
    return Message(message="All notifications marked as read")
