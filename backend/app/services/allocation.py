"""AllocationService: ranks drivers for a collection task using the Random Forest.
The admin sees the ranked list and confirms one driver; nothing is assigned automatically."""
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.ml.allocation_model import DriverAllocationModel
from app.ml.features import AVAILABILITY_CODE, PRIORITY_CODE, WASTE_DENSITY_KG_PER_LITRE
from app.models import Availability, CollectionTask, Driver, Emergency, EmergencyStatus, EmergencyType
from app.services.geo import haversine_km


def driver_emergency_info(db: Session, driver: Driver) -> tuple[int, float]:
    """(emergency_status, traffic_delay minutes) from the driver's open emergencies.
    There is no live traffic feed, so traffic/blockage reports add a fixed 30 minute delay."""
    types = set(db.scalars(select(Emergency.type).where(Emergency.driver_id == driver.id,
                                                       Emergency.status == EmergencyStatus.reported)))
    if not types:
        return 0, 0.0
    delay = 30.0 if types & {EmergencyType.heavy_traffic, EmergencyType.road_blockage} else 0.0
    return 1, delay


def build_features(db: Session, task: CollectionTask, driver: Driver) -> dict:
    b = task.dustbin
    d_lat = driver.last_latitude if driver.last_latitude is not None else settings.depot_latitude
    d_lng = driver.last_longitude if driver.last_longitude is not None else settings.depot_longitude
    distance = haversine_km(d_lat, d_lng, b.latitude, b.longitude) if b.latitude is not None else 5.0
    emergency, traffic = driver_emergency_info(db, driver)
    # an assigned task of this same driver should not count against them
    workload = driver.current_workload - (1 if task.driver_id == driver.id else 0)
    return {
        "distance_km": round(distance, 2),
        "driver_availability": AVAILABILITY_CODE[driver.availability.value],
        "current_workload": max(workload, 0),
        "vehicle_capacity": driver.vehicle.capacity_kg if driver.vehicle else 0,
        "estimated_task_load": round(b.capacity_litres * b.fill_percentage / 100 * WASTE_DENSITY_KG_PER_LITRE, 1),
        "dustbin_fill_percentage": b.fill_percentage,
        "task_priority": PRIORITY_CODE[task.priority.value],
        "traffic_delay": traffic,
        "emergency_status": emergency,
        "driver_completion_rate": driver.completion_rate,
    }


def _reasons(f: dict) -> list[str]:
    """Short human-readable hints shown next to the score."""
    out = [f"{f['distance_km']} km away", f"{f['current_workload']} open task(s)",
           f"{f['driver_completion_rate']:.0%} completion rate"]
    if f["vehicle_capacity"] == 0:
        out.append("no vehicle assigned")
    elif f["estimated_task_load"] > f["vehicle_capacity"]:
        out.append("vehicle too small for this load")
    if f["driver_availability"] == 0.5:
        out.append("currently busy")
    if f["emergency_status"]:
        out.append("has an open emergency")
    return out


def suggest_drivers(db: Session, task: CollectionTask, top_k: int = 5,
                    exclude_ids: set[int] | None = None) -> list[dict]:
    exclude_ids = exclude_ids or set()
    drivers = [d for d in db.scalars(select(Driver).where(Driver.availability != Availability.unavailable))
               if d.id not in exclude_ids]
    feats = [build_features(db, task, d) for d in drivers]
    scores = DriverAllocationModel.get().predict_scores(feats)
    # the forest often gives several drivers ~99%; on equal (rounded) scores the closer driver goes first
    ranked = sorted(zip(drivers, feats, scores), key=lambda x: (-round(x[2] * 100), x[1]["distance_km"]))
    return [{
        "driver_id": d.id, "code": d.code, "name": d.name, "availability": d.availability.value,
        "vehicle": d.vehicle.plate_number if d.vehicle else None,
        "score": round(s * 100, 1), "recommended": s >= 0.5, "features": f, "reasons": _reasons(f),
    } for d, f, s in ranked[:top_k]]
