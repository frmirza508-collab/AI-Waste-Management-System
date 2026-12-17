"""Endpoints for the Flutter driver app: the logged-in driver works on their own profile."""
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_driver
from app.models import (
    Availability, CollectionTask, Driver, Dustbin, DustbinStatus, Emergency, EmergencyStatus, TaskStatus, utcnow,
)
from app.schemas import AvailabilityUpdate, DriverOut
from app.services.system_settings import get_depot, get_threshold

router = APIRouter(prefix="/drivers/me", tags=["Driver app"])


class LocationIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


class HomeBin(BaseModel):
    id: int
    code: str
    location: str
    latitude: float
    longitude: float
    fill_percentage: float
    needs_collection: bool
    sensor: bool  # True when a sensor device reports this bin; otherwise the fill is simulated


class HomeOut(BaseModel):
    """Everything the driver app's Home map shows, in one call. All of it is live data."""
    name: str
    code: str | None
    availability: Availability
    threshold: float
    depot_latitude: float
    depot_longitude: float
    my_latitude: float | None
    my_longitude: float | None
    open_tasks: int
    done_today: int  # tasks this driver completed in the last 24 hours
    done_total: int
    bins: list[HomeBin]


@router.get("/home", response_model=HomeOut)
def my_home(driver: Driver = Depends(get_current_driver), db: Session = Depends(get_db)):
    threshold = get_threshold(db)
    depot_lat, depot_lng = get_depot(db)
    mine = select(func.count(CollectionTask.id)).where(CollectionTask.driver_id == driver.id)
    open_tasks = db.scalar(mine.where(CollectionTask.status.in_([TaskStatus.assigned, TaskStatus.in_progress])))
    done = mine.where(CollectionTask.status == TaskStatus.completed)
    done_today = db.scalar(done.where(CollectionTask.completed_at >= datetime.utcnow() - timedelta(hours=24)))
    bins = db.scalars(select(Dustbin).where(Dustbin.status == DustbinStatus.active, Dustbin.latitude.is_not(None),
                                            Dustbin.longitude.is_not(None)).order_by(Dustbin.code)).all()
    return HomeOut(
        name=driver.name, code=driver.code, availability=driver.availability, threshold=threshold,
        depot_latitude=depot_lat, depot_longitude=depot_lng,
        my_latitude=driver.last_latitude, my_longitude=driver.last_longitude,
        open_tasks=open_tasks or 0, done_today=done_today or 0, done_total=db.scalar(done) or 0,
        bins=[HomeBin(id=b.id, code=b.code, location=b.location, latitude=b.latitude, longitude=b.longitude,
                      fill_percentage=b.fill_percentage, needs_collection=b.fill_percentage >= threshold,
                      sensor=b.device_id is not None) for b in bins],
    )


@router.get("", response_model=DriverOut)
def my_profile(driver: Driver = Depends(get_current_driver)):
    return driver


@router.patch("/availability", response_model=DriverOut)
def set_my_availability(data: AvailabilityUpdate, driver: Driver = Depends(get_current_driver),
                        db: Session = Depends(get_db)):
    """A driver can go on duty (available) or off duty (unavailable). "busy" is set by the system."""
    if data.availability == Availability.busy:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Busy is set automatically during an emergency")
    open_emergency = db.scalar(select(Emergency.id).where(Emergency.driver_id == driver.id,
                                                          Emergency.status == EmergencyStatus.reported))
    if data.availability == Availability.available and open_emergency:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "You have an open emergency; the admin will resolve it")
    driver.availability = data.availability
    db.commit()
    return driver


@router.put("/location", response_model=DriverOut)
def update_my_location(data: LocationIn, driver: Driver = Depends(get_current_driver),
                       db: Session = Depends(get_db)):
    """GPS position from the phone; used as the start point of the next route and by the ML allocation."""
    driver.last_latitude, driver.last_longitude = data.latitude, data.longitude
    driver.last_location_at = utcnow()
    db.commit()
    return driver
