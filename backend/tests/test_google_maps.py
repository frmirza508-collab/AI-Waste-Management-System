"""Google Maps integration. No real key in tests: the Routes API calls are faked with monkeypatch."""
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.database import Base, add_missing_columns
from app.services import google_maps
from tests.helpers import new_bin, new_driver


def test_decode_polyline_google_example():
    # example from Google's polyline documentation
    assert google_maps.decode_polyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@") == [
        [38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]


def test_navigation_url_needs_no_key():
    url = google_maps.navigation_url((31.5, 74.3), [(31.51, 74.31), (31.52, 74.32)])
    assert url.startswith("https://www.google.com/maps/dir/?api=1")
    assert "origin=31.5%2C74.3" in url and "destination=31.52%2C74.32" in url and "waypoints=31.51%2C74.31" in url
    assert google_maps.navigation_url(None, []) is None


def test_no_key_means_no_google_calls(monkeypatch):
    monkeypatch.setattr(settings, "google_maps_api_key", "")
    assert google_maps.route_matrix([(31.5, 74.3), (31.6, 74.4)]) is None
    assert google_maps.road_path([(31.5, 74.3), (31.6, 74.4)]) is None


class FakeResponse:
    def __init__(self, data):
        self.data = data

    def raise_for_status(self):
        pass

    def json(self):
        return self.data


def fake_google(url, json, timeout, headers):
    assert headers["X-Goog-Api-Key"] == "test-key"
    if "computeRouteMatrix" in url:
        n = len(json["origins"])
        # road distance = 2 km per index step; originIndex/destinationIndex 0 is omitted like the real API
        elements = []
        for i in range(n):
            for j in range(n):
                el = {"distanceMeters": abs(i - j) * 2000, "condition": "ROUTE_EXISTS"}
                if i:
                    el["originIndex"] = i
                if j:
                    el["destinationIndex"] = j
                elements.append(el)
        return FakeResponse(elements)
    return FakeResponse({"routes": [{"distanceMeters": 8000, "duration": "960s",
                                     "polyline": {"encodedPolyline": "_p~iF~ps|U_ulLnnqC_mqNvxq`@"}}]})


def test_route_uses_google_when_key_set(client, auth, monkeypatch):
    monkeypatch.setattr(settings, "google_maps_api_key", "test-key")
    monkeypatch.setattr(google_maps.httpx, "post", fake_google)
    d = new_driver(client, auth, lat=31.50, lng=74.30)
    for i, lng in enumerate([74.31, 74.32]):
        b = new_bin(client, auth, code=f"DB-{i}", lat=31.50, lng=lng)
        t = client.post("/tasks", json={"dustbin_id": b["id"]}, headers=auth).json()
        client.post(f"/tasks/{t['id']}/assign", json={"driver_id": d["id"]}, headers=auth)
    route = client.post(f"/routes/drivers/{d['id']}/generate", headers=auth).json()
    assert route["distance_source"] == "google"
    assert route["total_distance_km"] == 8.0  # 0 -> 1 -> 2 -> 0 with the fake 2 km steps
    assert route["duration_minutes"] == 16.0
    assert route["path"][0] == [38.5, -120.2] and len(route["path"]) == 3
    assert route["google_maps_url"].startswith("https://www.google.com/maps/dir/")


def test_google_error_falls_back_to_haversine(client, auth, monkeypatch):
    def broken(*a, **k):
        raise RuntimeError("quota exceeded")
    monkeypatch.setattr(settings, "google_maps_api_key", "test-key")
    monkeypatch.setattr(google_maps.httpx, "post", broken)
    d = new_driver(client, auth)
    b = new_bin(client, auth)
    t = client.post("/tasks", json={"dustbin_id": b["id"]}, headers=auth).json()
    client.post(f"/tasks/{t['id']}/assign", json={"driver_id": d["id"]}, headers=auth)
    route = client.post(f"/routes/drivers/{d['id']}/generate", headers=auth).json()
    assert route["distance_source"] == "haversine" and route["path"] == []
    assert route["google_maps_url"]  # navigation link still works without the API


def test_add_missing_columns_upgrades_old_database():
    eng = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(eng)
    with eng.begin() as conn:  # pretend the database was created before path_polyline existed
        conn.execute(text("ALTER TABLE routes DROP COLUMN path_polyline"))
    add_missing_columns(eng)
    assert "path_polyline" in {c["name"] for c in inspect(eng).get_columns("routes")}
