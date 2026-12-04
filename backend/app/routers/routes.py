from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.deps import get_current_driver, require_admin
from app.models import Driver, Route
from app.schemas import RouteOut
from app.services.routing import generate_route

router = APIRouter(prefix="/routes", tags=["Routes (OR-Tools)"])


def _driver(db: Session, driver_id: int) -> Driver:
    d = db.get(Driver, driver_id)
    if d is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Driver not found")
    return d


def latest_route(db: Session, driver_id: int) -> Route | None:
    return db.scalar(select(Route).where(Route.driver_id == driver_id).order_by(Route.id.desc()).limit(1))


@router.get("", response_model=list[RouteOut], dependencies=[Depends(require_admin)])
def latest_routes(db: Session = Depends(get_db)):
    """Latest route of every driver (for the routes map)."""
    ids = select(func.max(Route.id)).group_by(Route.driver_id)
    return db.scalars(select(Route).where(Route.id.in_(ids)).order_by(Route.driver_id)).all()


@router.post("/drivers/{driver_id}/generate", response_model=RouteOut, status_code=201,
             dependencies=[Depends(require_admin)])
def generate(driver_id: int, db: Session = Depends(get_db)):
    return generate_route(db, _driver(db, driver_id))


@router.get("/drivers/{driver_id}", response_model=RouteOut, dependencies=[Depends(require_admin)])
def get_driver_route(driver_id: int, db: Session = Depends(get_db)):
    _driver(db, driver_id)
    route = latest_route(db, driver_id)
    if route is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No route generated for this driver yet")
    return route


@router.get("/my", response_model=RouteOut)
def my_route(driver: Driver = Depends(get_current_driver), db: Session = Depends(get_db)):
    """Driver app: latest route of the logged-in driver."""
    route = latest_route(db, driver.id)
    if route is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No route generated yet")
    return route
