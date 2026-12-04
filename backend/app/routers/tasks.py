from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_driver, get_current_user, require_admin
from app.models import (OPEN_TASK_STATUSES, CollectionTask, Driver, Role, TaskPriority, TaskStatus, User,
                        utcnow)
from app.routers.dustbins import get_bin_or_404
from app.schemas import TaskAssign, TaskCancel, TaskCreate, TaskOut
from app.services import tasks as svc

router = APIRouter(prefix="/tasks", tags=["Collection tasks"])


def get_task_or_404(db: Session, task_id: int) -> CollectionTask:
    t = db.get(CollectionTask, task_id)
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Task not found")
    return t


def _check_owner(task: CollectionTask, user: User):
    """Admins can act on any task, drivers only on their own."""
    if user.role == Role.admin:
        return
    if user.driver_profile is None or task.driver_id != user.driver_profile.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This task is not assigned to you")


@router.get("", response_model=list[TaskOut], dependencies=[Depends(require_admin)])
def list_tasks(status_: TaskStatus | None = Query(None, alias="status"), open_only: bool = False,
               driver_id: int | None = None, dustbin_id: int | None = None, priority: TaskPriority | None = None,
               db: Session = Depends(get_db)):
    q = select(CollectionTask).order_by(CollectionTask.created_at.desc(), CollectionTask.id.desc())
    if status_:
        q = q.where(CollectionTask.status == status_)
    if open_only:
        q = q.where(CollectionTask.status.in_(OPEN_TASK_STATUSES))
    if driver_id:
        q = q.where(CollectionTask.driver_id == driver_id)
    if dustbin_id:
        q = q.where(CollectionTask.dustbin_id == dustbin_id)
    if priority:
        q = q.where(CollectionTask.priority == priority)
    return db.scalars(q).all()


@router.post("", response_model=TaskOut, status_code=201, dependencies=[Depends(require_admin)])
def create_task(data: TaskCreate, db: Session = Depends(get_db)):
    b = get_bin_or_404(db, data.dustbin_id)
    if svc.open_task_for_bin(db, b.id):
        raise HTTPException(status.HTTP_409_CONFLICT, "This dustbin already has an open task")
    t = CollectionTask(dustbin_id=b.id, priority=data.priority, notes=data.notes,
                       fill_at_creation=b.fill_percentage, auto_created=False)
    db.add(t)
    db.commit()
    return t


@router.post("/check-thresholds", response_model=list[TaskOut], dependencies=[Depends(require_admin)])
def check_thresholds(db: Session = Depends(get_db)):
    """Run the threshold check now (it also runs after every simulator tick)."""
    return svc.check_thresholds(db)


@router.get("/my", response_model=list[TaskOut])
def my_tasks(include_closed: bool = False, driver: Driver = Depends(get_current_driver),
             db: Session = Depends(get_db)):
    q = select(CollectionTask).where(CollectionTask.driver_id == driver.id).order_by(CollectionTask.id.desc())
    if not include_closed:
        q = q.where(CollectionTask.status.in_(OPEN_TASK_STATUSES))
    return db.scalars(q).all()


@router.get("/{task_id}", response_model=TaskOut)
def get_task(task_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    t = get_task_or_404(db, task_id)
    _check_owner(t, user)
    return t


@router.post("/{task_id}/assign", response_model=TaskOut)
def assign(task_id: int, data: TaskAssign, db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    """Admin confirms the driver for a task (usually picked from the ML suggestions)."""
    t = get_task_or_404(db, task_id)
    d = db.get(Driver, data.driver_id)
    if d is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Driver not found")
    svc.assign_task(db, t, d, admin_id=admin.id)
    db.commit()
    return t


@router.post("/{task_id}/cancel", response_model=TaskOut, dependencies=[Depends(require_admin)])
def cancel(task_id: int, data: TaskCancel | None = None, db: Session = Depends(get_db)):
    t = get_task_or_404(db, task_id)
    if t.status not in OPEN_TASK_STATUSES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Task is already {t.status.value}")
    t.status = TaskStatus.cancelled
    t.cancelled_at = utcnow()
    if data and data.reason:
        t.notes = f"{t.notes or ''}\nCancelled: {data.reason}".strip()
    db.flush()
    svc.update_workload(db, t.driver)
    db.commit()
    return t


@router.post("/{task_id}/start", response_model=TaskOut)
def start(task_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    t = get_task_or_404(db, task_id)
    _check_owner(t, user)
    if t.status != TaskStatus.assigned:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Only assigned tasks can be started")
    t.status = TaskStatus.in_progress
    t.started_at = utcnow()
    db.commit()
    return t


@router.post("/{task_id}/complete", response_model=TaskOut)
def complete(task_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    t = get_task_or_404(db, task_id)
    _check_owner(t, user)
    svc.complete_task(db, t)
    db.commit()
    return t
