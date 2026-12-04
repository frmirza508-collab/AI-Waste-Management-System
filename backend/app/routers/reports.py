"""Analytics for the dashboard and the Reports page."""
from collections import Counter
from datetime import timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import (OPEN_TASK_STATUSES, Alert, Availability, CollectionTask, Driver, Dustbin, DustbinStatus,
                        Emergency, EmergencyStatus, EmergencyType, TaskReassignment, TaskStatus, Vehicle, utcnow)
from app.schemas import (CollectionHistoryOut, DayCount, DriverPerformance, EmergencyStatsOut, FillBucket,
                         SummaryOut)
from app.services.system_settings import get_threshold

router = APIRouter(prefix="/reports", tags=["Reports"], dependencies=[Depends(require_admin)])


def _count(db: Session, model, *where) -> int:
    return db.scalar(select(func.count()).select_from(model).where(*where)) or 0


@router.get("/summary", response_model=SummaryOut)
def summary(db: Session = Depends(get_db)):
    threshold = get_threshold(db)
    active = Dustbin.status == DustbinStatus.active
    by_status = dict(db.execute(select(CollectionTask.status, func.count()).group_by(CollectionTask.status)).all())
    return SummaryOut(
        total_dustbins=_count(db, Dustbin),
        active_dustbins=_count(db, Dustbin, active),
        full_dustbins=_count(db, Dustbin, active, Dustbin.fill_percentage >= threshold),
        average_fill=round(db.scalar(select(func.avg(Dustbin.fill_percentage)).where(active)) or 0, 1),
        fill_threshold=threshold,
        total_drivers=_count(db, Driver),
        available_drivers=_count(db, Driver, Driver.availability == Availability.available),
        busy_drivers=_count(db, Driver, Driver.availability == Availability.busy),
        unavailable_drivers=_count(db, Driver, Driver.availability == Availability.unavailable),
        total_vehicles=_count(db, Vehicle),
        tasks_by_status={s.value: by_status.get(s, 0) for s in TaskStatus},
        open_emergencies=_count(db, Emergency, Emergency.status == EmergencyStatus.reported),
        unread_notifications=_count(db, Alert, Alert.is_read.is_(False)),
    )


@router.get("/collection-history", response_model=CollectionHistoryOut)
def collection_history(days: int = Query(14, ge=1, le=90), db: Session = Depends(get_db)):
    start = (utcnow() - timedelta(days=days - 1)).date()
    table = {(start + timedelta(days=i)).isoformat(): DayCount(date=(start + timedelta(days=i)).isoformat())
             for i in range(days)}
    for t in db.scalars(select(CollectionTask)):  # small data set, grouping in Python keeps it DB-neutral
        for field, stamp in (("created", t.created_at), ("completed", t.completed_at), ("cancelled", t.cancelled_at)):
            if stamp and stamp.date().isoformat() in table:
                row = table[stamp.date().isoformat()]
                setattr(row, field, getattr(row, field) + 1)
    recent = db.scalars(select(CollectionTask).where(CollectionTask.status == TaskStatus.completed)
                        .order_by(CollectionTask.completed_at.desc()).limit(20)).all()
    return CollectionHistoryOut(days=list(table.values()), recent_completed=recent)


@router.get("/driver-performance", response_model=list[DriverPerformance])
def driver_performance(db: Session = Depends(get_db)):
    out = []
    for d in db.scalars(select(Driver).order_by(Driver.id)):
        tasks = db.scalars(select(CollectionTask).where(CollectionTask.driver_id == d.id)).all()
        done = [t for t in tasks if t.status == TaskStatus.completed]
        minutes = [(t.completed_at - t.assigned_at).total_seconds() / 60 for t in done if t.assigned_at]
        out.append(DriverPerformance(
            driver_id=d.id, code=d.code, name=d.name, availability=d.availability.value,
            completed=len(done), open=sum(t.status in OPEN_TASK_STATUSES for t in tasks),
            cancelled=sum(t.status == TaskStatus.cancelled for t in tasks),
            reassigned_away=_count(db, TaskReassignment, TaskReassignment.from_driver_id == d.id),
            emergencies=_count(db, Emergency, Emergency.driver_id == d.id),
            completion_rate=d.completion_rate,
            avg_completion_minutes=round(sum(minutes) / len(minutes), 1) if minutes else None))
    return out


@router.get("/emergency-stats", response_model=EmergencyStatsOut)
def emergency_stats(days: int = Query(30, ge=1, le=365), db: Session = Depends(get_db)):
    rows = db.scalars(select(Emergency)).all()
    types = Counter(e.type.value for e in rows)
    since = (utcnow() - timedelta(days=days - 1)).date()
    per_day = Counter(e.created_at.date().isoformat() for e in rows if e.created_at.date() >= since)
    return EmergencyStatsOut(
        total=len(rows), open=sum(e.status == EmergencyStatus.reported for e in rows),
        resolved=sum(e.status == EmergencyStatus.resolved for e in rows),
        by_type={t.value: types.get(t.value, 0) for t in EmergencyType},
        by_day=[{"date": k, "count": v} for k, v in sorted(per_day.items())])


@router.get("/fill-distribution", response_model=list[FillBucket])
def fill_distribution(db: Session = Depends(get_db)):
    fills = db.scalars(select(Dustbin.fill_percentage).where(Dustbin.status == DustbinStatus.active)).all()
    edges = [(0, 25), (25, 50), (50, 75), (75, 90), (90, 101)]
    return [FillBucket(range=f"{lo}-{min(hi, 100)}%", count=sum(lo <= f < hi for f in fills)) for lo, hi in edges]
