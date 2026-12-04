"""Emergency flow: store report -> update driver availability -> notify admin
-> ML suggests replacement drivers -> admin confirms -> tasks move (TaskReassignment)."""
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (AlertType, Availability, CollectionTask, Driver, Emergency, EmergencyStatus, EmergencyType,
                        TaskStatus, utcnow)
from app.services.tasks import assign_task, notify

LABELS = {EmergencyType.vehicle_breakdown: "Vehicle breakdown", EmergencyType.heavy_traffic: "Heavy traffic",
          EmergencyType.road_blockage: "Road blockage", EmergencyType.other: "Other emergency"}

# a broken vehicle means the driver cannot work; the other types only slow the driver down
NEW_AVAILABILITY = {EmergencyType.vehicle_breakdown: Availability.unavailable,
                    EmergencyType.heavy_traffic: Availability.busy,
                    EmergencyType.road_blockage: Availability.busy,
                    EmergencyType.other: Availability.busy}


def open_driver_tasks(db: Session, driver_id: int) -> list[CollectionTask]:
    return db.scalars(select(CollectionTask).where(
        CollectionTask.driver_id == driver_id,
        CollectionTask.status.in_([TaskStatus.assigned, TaskStatus.in_progress])).order_by(CollectionTask.id)).all()


def report(db: Session, driver: Driver, type_: EmergencyType, description: str | None,
           lat: float | None, lng: float | None) -> Emergency:
    e = Emergency(driver_id=driver.id, type=type_, description=description, latitude=lat, longitude=lng)
    db.add(e)
    driver.availability = NEW_AVAILABILITY[type_]
    if lat is not None and lng is not None:
        driver.last_latitude, driver.last_longitude = lat, lng
    db.flush()
    tasks = open_driver_tasks(db, driver.id)
    notify(db, AlertType.emergency, f"{LABELS[type_]} reported by {driver.name}",
           f"{driver.code} reported: {description or LABELS[type_]}. {len(tasks)} open task(s) may need reassignment.",
           severity="critical" if type_ in (EmergencyType.vehicle_breakdown, EmergencyType.road_blockage) else "warning",
           driver_id=driver.id, emergency_id=e.id)
    db.commit()
    return e


def reassign(db: Session, e: Emergency, to_driver: Driver, task_ids: list[int] | None, admin_id: int):
    if e.status != EmergencyStatus.reported:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Emergency is already resolved")
    if to_driver.id == e.driver_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Choose a different driver")
    tasks = open_driver_tasks(db, e.driver_id)
    if task_ids is not None:
        tasks = [t for t in tasks if t.id in set(task_ids)]
    if not tasks:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No open tasks to reassign")
    for t in tasks:
        assign_task(db, t, to_driver, reason=f"Emergency: {LABELS[e.type]}", emergency_id=e.id, admin_id=admin_id)
    notify(db, AlertType.reassignment, f"{len(tasks)} task(s) moved to {to_driver.name}",
           f"Tasks {', '.join('#' + str(t.id) for t in tasks)} moved from {e.driver.name} to {to_driver.name} "
           f"after emergency #{e.id}.", driver_id=to_driver.id, emergency_id=e.id)
    db.commit()
    return tasks


def resolve(db: Session, e: Emergency) -> Emergency:
    if e.status == EmergencyStatus.resolved:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Emergency is already resolved")
    e.status = EmergencyStatus.resolved
    e.resolved_at = utcnow()
    db.flush()
    still_open = db.scalar(select(Emergency.id).where(Emergency.driver_id == e.driver_id,
                                                     Emergency.status == EmergencyStatus.reported))
    if not still_open:
        e.driver.availability = Availability.available
    db.commit()
    return e
