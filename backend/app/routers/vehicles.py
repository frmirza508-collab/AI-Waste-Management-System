from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import require_admin
from app.models import Driver, Vehicle
from app.schemas import Message, VehicleCreate, VehicleOut, VehicleUpdate

router = APIRouter(prefix="/vehicles", tags=["Vehicles"], dependencies=[Depends(require_admin)])


def _get(db: Session, vehicle_id: int) -> Vehicle:
    v = db.get(Vehicle, vehicle_id)
    if v is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Vehicle not found")
    return v


def _plate_taken(db: Session, plate: str, exclude_id: int | None = None) -> bool:
    q = select(Vehicle).where(Vehicle.plate_number == plate.upper())
    if exclude_id:
        q = q.where(Vehicle.id != exclude_id)
    return db.scalar(q) is not None


@router.post("", response_model=VehicleOut, status_code=201)
def create_vehicle(data: VehicleCreate, db: Session = Depends(get_db)):
    if _plate_taken(db, data.plate_number):
        raise HTTPException(status.HTTP_409_CONFLICT, "Plate number already exists")
    v = Vehicle(**data.model_dump())
    v.plate_number = v.plate_number.upper()
    db.add(v)
    db.commit()
    return v


@router.get("", response_model=list[VehicleOut])
def list_vehicles(search: str | None = None, status_: str | None = Query(None, alias="status"),
                  db: Session = Depends(get_db)):
    q = select(Vehicle).order_by(Vehicle.id)
    if search:
        q = q.where(or_(Vehicle.plate_number.ilike(f"%{search}%"), Vehicle.vehicle_type.ilike(f"%{search}%")))
    if status_:
        q = q.where(Vehicle.status == status_)
    return db.scalars(q).all()


@router.get("/{vehicle_id}", response_model=VehicleOut)
def get_vehicle(vehicle_id: int, db: Session = Depends(get_db)):
    return _get(db, vehicle_id)


@router.patch("/{vehicle_id}", response_model=VehicleOut)
def update_vehicle(vehicle_id: int, data: VehicleUpdate, db: Session = Depends(get_db)):
    v = _get(db, vehicle_id)
    changes = data.model_dump(exclude_unset=True)
    if "plate_number" in changes:
        if _plate_taken(db, changes["plate_number"], v.id):
            raise HTTPException(status.HTTP_409_CONFLICT, "Plate number already exists")
        changes["plate_number"] = changes["plate_number"].upper()
    for field, value in changes.items():
        setattr(v, field, value)
    db.commit()
    return v


@router.delete("/{vehicle_id}", response_model=Message)
def delete_vehicle(vehicle_id: int, db: Session = Depends(get_db)):
    v = _get(db, vehicle_id)
    # unlink from drivers before deleting
    for d in db.scalars(select(Driver).where(Driver.vehicle_id == v.id)):
        d.vehicle_id = None
    db.delete(v)
    db.commit()
    return Message(message="Vehicle deleted")
