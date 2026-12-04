"""Route optimisation with Google OR-Tools (this is an optimisation solver, NOT an ML model).
Distances: haversine by default; Google Distance Matrix only when GOOGLE_MAPS_API_KEY is set."""
import logging

import httpx
from fastapi import HTTPException, status
from ortools.constraint_solver import pywrapcp, routing_enums_pb2
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import CollectionTask, Driver, Route, RouteStop, TaskStatus
from app.services.geo import haversine_km
from app.services.system_settings import get_depot

log = logging.getLogger("uvicorn")


def haversine_matrix(points: list[tuple[float, float]]) -> list[list[float]]:
    return [[haversine_km(*a, *b) for b in points] for a in points]


def google_matrix(points: list[tuple[float, float]]) -> list[list[float]] | None:
    """Road distances from Google (km). Returns None on any problem so we can fall back."""
    if not settings.google_maps_api_key or len(points) > 10:  # free tier: max 100 elements per request
        return None
    locs = "|".join(f"{lat},{lng}" for lat, lng in points)
    try:
        r = httpx.get("https://maps.googleapis.com/maps/api/distancematrix/json",
                      params={"origins": locs, "destinations": locs, "key": settings.google_maps_api_key},
                      timeout=10)
        data = r.json()
        return [[el["distance"]["value"] / 1000 for el in row["elements"]] for row in data["rows"]]
    except Exception as e:  # network error, quota, bad key ...
        log.warning("Google distance matrix failed, using haversine: %s", e)
        return None


def solve_order(matrix: list[list[float]]) -> list[int]:
    """Shortest round trip starting and ending at node 0 (the start point). Returns the visiting order."""
    n = len(matrix)
    if n <= 2:
        return list(range(1, n))
    manager = pywrapcp.RoutingIndexManager(n, 1, 0)
    routing = pywrapcp.RoutingModel(manager)

    def dist(i, j):  # OR-Tools needs integers -> metres
        return int(matrix[manager.IndexToNode(i)][manager.IndexToNode(j)] * 1000)

    routing.SetArcCostEvaluatorOfAllVehicles(routing.RegisterTransitCallback(dist))
    params = pywrapcp.DefaultRoutingSearchParameters()
    params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    params.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH
    params.time_limit.seconds = 2
    solution = routing.SolveWithParameters(params)
    if solution is None:
        return list(range(1, n))
    order, index = [], routing.Start(0)
    while not routing.IsEnd(index):
        node = manager.IndexToNode(index)
        if node != 0:
            order.append(node)
        index = solution.Value(routing.NextVar(index))
    return order


def generate_route(db: Session, driver: Driver) -> Route:
    tasks = db.scalars(select(CollectionTask).where(
        CollectionTask.driver_id == driver.id,
        CollectionTask.status.in_([TaskStatus.assigned, TaskStatus.in_progress]))).all()
    tasks = [t for t in tasks if t.dustbin.latitude is not None and t.dustbin.longitude is not None]
    if not tasks:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Driver has no assigned tasks with GPS coordinates")

    depot = get_depot(db)
    start = (driver.last_latitude, driver.last_longitude) if driver.last_latitude is not None else depot
    points = [start] + [(t.dustbin.latitude, t.dustbin.longitude) for t in tasks]
    matrix = google_matrix(points)
    source = "google" if matrix else "haversine"
    matrix = matrix or haversine_matrix(points)

    order = solve_order(matrix)
    route = Route(driver_id=driver.id, distance_source=source, start_latitude=start[0], start_longitude=start[1])
    prev, total = 0, 0.0
    for seq, node in enumerate(order, start=1):
        t = tasks[node - 1]
        leg = matrix[prev][node]
        total += leg
        route.stops.append(RouteStop(sequence=seq, task_id=t.id, dustbin_id=t.dustbin_id, latitude=points[node][0],
                                     longitude=points[node][1], distance_from_prev_km=round(leg, 3)))
        prev = node
    total += matrix[prev][0]  # back to the start point
    route.total_distance_km = round(total, 3)
    db.add(route)
    db.commit()
    return route
