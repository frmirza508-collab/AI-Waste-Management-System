"""Google Maps helpers.

- Road distances and the road path come from the Google Routes API, only when GOOGLE_MAPS_API_KEY is set.
  (The older Distance Matrix / Directions APIs are "legacy" and cannot be enabled on new Google Cloud projects.)
- Every function returns None on any problem, so the caller can fall back to haversine / straight lines.
- navigation_url() needs no key: it opens Google Maps (website or phone app) with the stops filled in.
"""
import logging
from urllib.parse import urlencode

import httpx

from app.core.config import settings

log = logging.getLogger("uvicorn")

MATRIX_URL = "https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix"
ROUTES_URL = "https://routes.googleapis.com/directions/v2:computeRoutes"
MAX_MATRIX_POINTS = 25  # 25 x 25 = 625 elements, the Routes API limit without live traffic
MAX_INTERMEDIATES = 25


def enabled() -> bool:
    return bool(settings.google_maps_api_key)


def _waypoint(lat: float, lng: float) -> dict:
    return {"location": {"latLng": {"latitude": lat, "longitude": lng}}}


def _post(url: str, body: dict, field_mask: str):
    r = httpx.post(url, json=body, timeout=15, headers={
        "X-Goog-Api-Key": settings.google_maps_api_key, "X-Goog-FieldMask": field_mask})
    r.raise_for_status()
    return r.json()


def route_matrix(points: list[tuple[float, float]]) -> list[list[float]] | None:
    """Road distance (km) between every pair of points, or None."""
    if not enabled() or len(points) > MAX_MATRIX_POINTS:
        return None
    wps = [{"waypoint": _waypoint(lat, lng)} for lat, lng in points]
    try:
        elements = _post(MATRIX_URL, {"origins": wps, "destinations": wps, "travelMode": "DRIVE",
                                      "routingPreference": "TRAFFIC_UNAWARE"},
                         "originIndex,destinationIndex,distanceMeters,condition")
        n = len(points)
        matrix = [[0.0] * n for _ in range(n)]
        for el in elements:
            i, j = el.get("originIndex", 0), el.get("destinationIndex", 0)  # 0 is left out of the JSON
            if i != j and el.get("condition") != "ROUTE_EXISTS":
                return None  # one pair has no road route -> do not mix sources
            matrix[i][j] = el.get("distanceMeters", 0) / 1000
        return matrix
    except Exception as e:  # network error, quota, bad key ...
        log.warning("Google route matrix failed, using haversine: %s", e)
        return None


def road_path(points: list[tuple[float, float]]) -> dict | None:
    """Road route that visits the points in the given order and returns to the first one.
    Returns {"polyline": encoded string, "distance_km": float, "duration_minutes": float} or None."""
    if not enabled() or len(points) < 2 or len(points) - 1 > MAX_INTERMEDIATES:
        return None
    body = {"origin": _waypoint(*points[0]), "destination": _waypoint(*points[0]),
            "intermediates": [_waypoint(lat, lng) for lat, lng in points[1:]],
            "travelMode": "DRIVE", "routingPreference": "TRAFFIC_UNAWARE"}
    try:
        data = _post(ROUTES_URL, body, "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline")
        route = data["routes"][0]
        seconds = float(route.get("duration", "0s").rstrip("s"))
        return {"polyline": route["polyline"]["encodedPolyline"],
                "distance_km": route.get("distanceMeters", 0) / 1000,
                "duration_minutes": round(seconds / 60, 1)}
    except Exception as e:
        log.warning("Google road path failed, drawing straight lines: %s", e)
        return None


def decode_polyline(encoded: str) -> list[list[float]]:
    """Google's encoded polyline format -> [[lat, lng], ...] (precision 5)."""
    points, index, lat, lng = [], 0, 0, 0
    while index < len(encoded):
        for is_lng in (False, True):
            shift, result = 0, 0
            while True:
                b = ord(encoded[index]) - 63
                index += 1
                result |= (b & 0x1F) << shift
                shift += 5
                if b < 0x20:
                    break
            delta = ~(result >> 1) if result & 1 else result >> 1
            if is_lng:
                lng += delta
            else:
                lat += delta
        points.append([lat / 1e5, lng / 1e5])
    return points


def navigation_url(start: tuple[float, float] | None, stops: list[tuple[float, float]]) -> str | None:
    """Google Maps directions link (no API key needed). Google allows at most 9 waypoints in a link,
    so long routes are cut after the 10th stop."""
    if not stops:
        return None
    stops = stops[:10]
    params = {"api": "1", "destination": f"{stops[-1][0]},{stops[-1][1]}", "travelmode": "driving"}
    if start:
        params["origin"] = f"{start[0]},{start[1]}"
    if len(stops) > 1:
        params["waypoints"] = "|".join(f"{lat},{lng}" for lat, lng in stops[:-1])
    return "https://www.google.com/maps/dir/?" + urlencode(params)
