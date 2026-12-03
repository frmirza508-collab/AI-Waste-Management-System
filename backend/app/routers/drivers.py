from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import AccountStatus, Availability, CollectionTask, Driver, Vehicle
from app.schemas import AvailabilityUpdate, DriverCreate, DriverOut, DriverUpdate, Message

router = APIRouter(prefix="/drivers", tags=["Drivers"], dependencies=[Depends(require_admin)])


def _get(db: Session, driver_id: int) -> Driver:
    d = db.get(Driver, driver_id)
    if d is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Driver not found")
    return d


def _check_vehicle(db: Session, vehicle_id: int | None, driver_id: int | None = None):
    """A vehicle must exist and can belong to only one driver."""
    if vehicle_id is None:
        return
    if db.get(Vehicle, vehicle_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Vehicle not found")
    q = select(Driver).where(Driver.vehicle_id == vehicle_id)
    if driver_id:
        q = q.where(Driver.id != driver_id)
    if db.scalar(q):
        raise HTTPException(status.HTTP_409_CONFLICT, "Vehicle is already assigned to another driver")


@router.post("", response_model=DriverOut, status_code=201)
def create_driver(data: DriverCreate, db: Session = Depends(get_db)):
    _check_vehicle(db, data.vehicle_id)
    d = Driver(**data.model_dump())
    db.add(d)
    db.flush()  # get the id first
    d.code = f"DRV-{d.id:03d}"
    db.commit()
    return d


@router.get("", response_model=list[DriverOut])
def list_drivers(search: str | None = None, availability: Availability | None = None,
                 db: Session = Depends(get_db)):
    q = select(Driver).order_by(Driver.id)
    if search:
        like = f"%{search}%"
        q = q.where(or_(Driver.name.ilike(like), Driver.code.ilike(like), Driver.phone.ilike(like)))
    if availability:
        q = q.where(Driver.availability == availability)
    return db.scalars(q).all()


@router.get("/{driver_id}", response_model=DriverOut)
def get_driver(driver_id: int, db: Session = Depends(get_db)):
    return _get(db, driver_id)


@router.patch("/{driver_id}", response_model=DriverOut)
def update_driver(driver_id: int, data: DriverUpdate, db: Session = Depends(get_db)):
    d = _get(db, driver_id)
    changes = data.model_dump(exclude_unset=True)
    if "vehicle_id" in changes:
        _check_vehicle(db, changes["vehicle_id"], d.id)
    for field, value in changes.items():
        setattr(d, field, value)
    db.commit()
    return d


@router.patch("/{driver_id}/availability", response_model=DriverOut)
def set_availability(driver_id: int, data: AvailabilityUpdate, db: Session = Depends(get_db)):
    d = _get(db, driver_id)
    d.availability = data.availability
    db.commit()
    return d


@router.delete("/{driver_id}", response_model=Message)
def delete_driver(driver_id: int, db: Session = Depends(get_db)):
    d = _get(db, driver_id)
    if db.scalar(select(CollectionTask.id).where(CollectionTask.driver_id == d.id).limit(1)):
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Driver has task history; set availability to unavailable instead")
    if d.user is not None:  # keep the login row for history but block it
        d.user.status = AccountStatus.suspended
    db.delete(d)
    db.commit()
    return Message(message="Driver deleted")
