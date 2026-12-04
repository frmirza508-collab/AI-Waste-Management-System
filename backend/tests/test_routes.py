from app.services.geo import haversine_km
from app.services.routing import solve_order
from tests.helpers import new_bin, new_driver


def test_haversine_known_distance():
    # Lahore -> Islamabad is roughly 270 km in a straight line
    assert 250 < haversine_km(31.5204, 74.3587, 33.6844, 73.0479) < 290


def test_solver_finds_short_round_trip():
    # points on a line: 0 -- 1 -- 2 -- 3; best round trip visits 1,2,3 in order (or reversed)
    pts = [0, 1, 2, 3]
    matrix = [[abs(a - b) for b in pts] for a in pts]
    assert solve_order(matrix) in ([1, 2, 3], [3, 2, 1])


def _assigned_tasks(client, auth, driver_id, coords):
    for i, (lat, lng) in enumerate(coords):
        b = new_bin(client, auth, code=f"DB-{i}", lat=lat, lng=lng)
        t = client.post("/tasks", json={"dustbin_id": b["id"]}, headers=auth).json()
        client.post(f"/tasks/{t['id']}/assign", json={"driver_id": driver_id}, headers=auth)


def test_generate_and_get_route(client, auth):
    d = new_driver(client, auth, lat=31.50, lng=74.30)
    _assigned_tasks(client, auth, d["id"], [(31.50, 74.33), (31.50, 74.31), (31.50, 74.32)])
    r = client.post(f"/routes/drivers/{d['id']}/generate", headers=auth)
    assert r.status_code == 201
    route = r.json()
    lngs = [s["longitude"] for s in route["stops"]]
    assert [s["sequence"] for s in route["stops"]] == [1, 2, 3]
    assert lngs in ([74.31, 74.32, 74.33], [74.33, 74.32, 74.31])
    expected = 2 * haversine_km(31.50, 74.30, 31.50, 74.33)  # out and back along the line
    assert abs(route["total_distance_km"] - expected) < 0.01
    assert route["distance_source"] == "haversine"
    assert client.get(f"/routes/drivers/{d['id']}", headers=auth).json()["id"] == route["id"]
    assert len(client.get("/routes", headers=auth).json()) == 1


def test_route_without_tasks_400(client, auth):
    d = new_driver(client, auth)
    assert client.post(f"/routes/drivers/{d['id']}/generate", headers=auth).status_code == 400
    assert client.get(f"/routes/drivers/{d['id']}", headers=auth).status_code == 404
