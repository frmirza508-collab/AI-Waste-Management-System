"""Collection task rules shared by several routers."""
from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (OPEN_TASK_STATUSES, Alert, AlertType, Availability, CollectionTask, Driver, Dustbin,
                        DustbinStatus, TaskPriority, TaskReassignment, TaskStatus, utcnow)
from app.services.system_settings import get_threshold


def notify(db: Session, type_: AlertType, title: str, message: str, severity: str = "info", **links) -> Alert:
    alert = Alert(type=type_, title=title, message=message, severity=severity, **links)
    db.add(alert)
    return alert


def open_task_for_bin(db: Session, dustbin_id: int) -> CollectionTask | None:
    return db.scalar(select(CollectionTask).where(CollectionTask.dustbin_id == dustbin_id,
                                                  CollectionTask.status.in_(OPEN_TASK_STATUSES)))


def priority_for_fill(fill: float) -> TaskPriority:
    return TaskPriority.high if fill >= 95 else TaskPriority.medium


def check_thresholds(db: Session) -> list[CollectionTask]:
    """Create one alert + one pending task for every active bin at/above the threshold.
    Bins that already have an open task are skipped (no duplicates)."""
    threshold = get_threshold(db)
    bins = db.scalars(select(Dustbin).where(Dustbin.status == DustbinStatus.active,
                                            Dustbin.fill_percentage >= threshold)).all()
    created = []
    for b in bins:
        if open_task_for_bin(db, b.id):
            continue
        task = CollectionTask(dustbin_id=b.id, priority=priority_for_fill(b.fill_percentage),
                              fill_at_creation=b.fill_percentage)
        db.add(task)
        db.flush()
        notify(db, AlertType.threshold, f"Dustbin {b.code} needs collection",
               f"{b.code} at {b.location} is {b.fill_percentage:.0f}% full (threshold {threshold:.0f}%). "
               f"Collection task #{task.id} created.",
               severity="critical" if task.priority == TaskPriority.high else "warning",
               dustbin_id=b.id, task_id=task.id)
        created.append(task)
    db.commit()
    return created


def update_workload(db: Session, driver: Driver | None):
    """current_workload = number of open tasks of the driver."""
    if driver is None:
        return
    driver.current_workload = db.scalar(
        select(func.count()).select_from(CollectionTask)
        .where(CollectionTask.driver_id == driver.id, CollectionTask.status.in_(OPEN_TASK_STATUSES))) or 0


def update_completion_rate(db: Session, driver: Driver):
    """completed / (completed + cancelled while assigned to this driver)."""
    rows = dict(db.execute(select(CollectionTask.status, func.count())
                           .where(CollectionTask.driver_id == driver.id,
                                  CollectionTask.status.in_([TaskStatus.completed, TaskStatus.cancelled]))
                           .group_by(CollectionTask.status)).all())
    done, cancelled = rows.get(TaskStatus.completed, 0), rows.get(TaskStatus.cancelled, 0)
    if done + cancelled:
        driver.completion_rate = round(done / (done + cancelled), 3)


def assign_task(db: Session, task: CollectionTask, driver: Driver, reason: str = "Manual reassignment by admin",
                emergency_id: int | None = None, admin_id: int | None = None) -> CollectionTask:
    """Assign (or re-assign) a task. A change of driver is stored as a TaskReassignment."""
    if emergency_id is None and task.status not in (TaskStatus.pending, TaskStatus.assigned):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Cannot assign a task that is {task.status.value}")
    if driver.availability == Availability.unavailable:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Driver {driver.name} is unavailable")
    old = task.driver
    if old and old.id != driver.id:
        db.add(TaskReassignment(task_id=task.id, from_driver_id=old.id, to_driver_id=driver.id, reason=reason,
                                emergency_id=emergency_id, confirmed_by=admin_id))
    task.driver_id = driver.id
    task.status = TaskStatus.assigned
    task.assigned_at = utcnow()
    db.flush()
    update_workload(db, driver)
    if old and old.id != driver.id:
        update_workload(db, old)
    return task


def complete_task(db: Session, task: CollectionTask) -> CollectionTask:
    from app.services.simulator import record_reading  # avoid import cycle

    if task.status not in (TaskStatus.assigned, TaskStatus.in_progress):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Cannot complete a task that is {task.status.value}")
    task.status = TaskStatus.completed
    task.completed_at = utcnow()
    record_reading(db, task.dustbin, 0, simulated=False)  # bin emptied
    db.flush()
    update_workload(db, task.driver)
    update_completion_rate(db, task.driver)
    return task
