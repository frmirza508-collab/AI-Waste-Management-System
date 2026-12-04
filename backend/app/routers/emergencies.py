from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_driver, get_current_user, require_admin
from app.ml.trainer import SYNTHETIC_NOTE
from app.models import Driver, Emergency, EmergencyStatus, EmergencyType, Role, TaskReassignment, User
from app.schemas import (EmergencyCreate, EmergencyDetail, EmergencyOut, EmergencySuggestionsOut, ReassignIn,
                         ReassignmentOut, ReportedEmergency, TaskOut, TaskSuggestions)
from app.services import emergency as svc
from app.services.allocation import suggest_drivers

router = APIRouter(tags=["Emergencies"])


def _get(db: Session, emergency_id: int) -> Emergency:
    e = db.get(Emergency, emergency_id)
    if e is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Emergency not found")
    return e


@router.post("/emergencies", response_model=ReportedEmergency, status_code=201)
def report_emergency(data: EmergencyCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    """Drivers report for themselves; an admin must give driver_id."""
    if user.role == Role.admin:
        driver = db.get(Driver, data.driver_id) if data.driver_id else None
        if driver is None:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "driver_id of an existing driver is required")
    else:
        driver = user.driver_profile
        if driver is None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "No driver profile linked to this account")
    e = svc.report(db, driver, data.type, data.description, data.latitude, data.longitude)
    return ReportedEmergency(emergency=e, driver_availability=driver.availability,
                             affected_task_ids=[t.id for t in svc.open_driver_tasks(db, driver.id)])


@router.get("/emergencies", response_model=list[EmergencyOut], dependencies=[Depends(require_admin)])
def list_emergencies(status_: EmergencyStatus | None = Query(None, alias="status"),
                     type_: EmergencyType | None = Query(None, alias="type"), driver_id: int | None = None,
                     db: Session = Depends(get_db)):
    q = select(Emergency).order_by(Emergency.created_at.desc(), Emergency.id.desc())
    if status_:
        q = q.where(Emergency.status == status_)
    if type_:
        q = q.where(Emergency.type == type_)
    if driver_id:
        q = q.where(Emergency.driver_id == driver_id)
    return db.scalars(q).all()


@router.get("/emergencies/my", response_model=list[EmergencyOut])
def my_emergencies(driver: Driver = Depends(get_current_driver), db: Session = Depends(get_db)):
    return db.scalars(select(Emergency).where(Emergency.driver_id == driver.id).order_by(Emergency.id.desc())).all()


@router.get("/emergencies/{emergency_id}", response_model=EmergencyDetail, dependencies=[Depends(require_admin)])
def get_emergency(emergency_id: int, db: Session = Depends(get_db)):
    e = _get(db, emergency_id)
    out = EmergencyDetail.model_validate(e)
    out.affected_tasks = [TaskOut.model_validate(t) for t in svc.open_driver_tasks(db, e.driver_id)]
    out.reassignments = db.scalars(select(TaskReassignment).where(TaskReassignment.emergency_id == e.id)).all()
    return out


@router.get("/emergencies/{emergency_id}/suggestions", response_model=EmergencySuggestionsOut,
            dependencies=[Depends(require_admin)])
def emergency_suggestions(emergency_id: int, top_k: int = Query(5, ge=1, le=20), db: Session = Depends(get_db)):
    """ML-ranked replacement drivers for every open task of the reporting driver."""
    e = _get(db, emergency_id)
    items = [TaskSuggestions(task=t, suggestions=suggest_drivers(db, t, top_k, exclude_ids={e.driver_id}))
             for t in svc.open_driver_tasks(db, e.driver_id)]
    return EmergencySuggestionsOut(emergency_id=e.id, tasks=items, note=SYNTHETIC_NOTE)


@router.post("/emergencies/{emergency_id}/reassign", response_model=list[TaskOut])
def reassign(emergency_id: int, data: ReassignIn, db: Session = Depends(get_db),
             admin: User = Depends(require_admin)):
    """Admin confirms the replacement driver; tasks move and TaskReassignment rows are stored."""
    e = _get(db, emergency_id)
    to_driver = db.get(Driver, data.to_driver_id)
    if to_driver is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Driver not found")
    return svc.reassign(db, e, to_driver, data.task_ids, admin.id)


@router.post("/emergencies/{emergency_id}/resolve", response_model=EmergencyOut, dependencies=[Depends(require_admin)])
def resolve(emergency_id: int, db: Session = Depends(get_db)):
    return svc.resolve(db, _get(db, emergency_id))


@router.get("/reassignments", response_model=list[ReassignmentOut], dependencies=[Depends(require_admin)])
def list_reassignments(task_id: int | None = None, db: Session = Depends(get_db)):
    q = select(TaskReassignment).order_by(TaskReassignment.id.desc())
    if task_id:
        q = q.where(TaskReassignment.task_id == task_id)
    return db.scalars(q).all()
