"""Endpoints for the Flutter driver app: the logged-in driver works on their own profile."""
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_driver
from app.models import Availability, Driver, Emergency, EmergencyStatus
from app.schemas import AvailabilityUpdate, DriverOut

router = APIRouter(prefix="/drivers/me", tags=["Driver app"])


class LocationIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)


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
    db.commit()
    return driver
