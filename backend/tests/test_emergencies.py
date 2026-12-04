from tests.helpers import driver_headers, new_bin, new_driver


def _setup(client, auth):
    """Two drivers with vehicles; driver A has two assigned tasks."""
    v1 = client.post("/vehicles", json={"plate_number": "LEA-1", "capacity_kg": 3000}, headers=auth).json()
    v2 = client.post("/vehicles", json={"plate_number": "LEA-2", "capacity_kg": 3000}, headers=auth).json()
    a = new_driver(client, auth, "Ali Raza", vehicle_id=v1["id"])
    b = new_driver(client, auth, "Bilal Ahmed", lat=31.505, lng=74.335, vehicle_id=v2["id"])
    task_ids = []
    for i in range(2):
        bin_ = new_bin(client, auth, code=f"DB-{i}", lat=31.50 + i / 100, lng=74.33)
        t = client.post("/tasks", json={"dustbin_id": bin_["id"]}, headers=auth).json()
        client.post(f"/tasks/{t['id']}/assign", json={"driver_id": a["id"]}, headers=auth)
        task_ids.append(t["id"])
    return a, b, task_ids


def test_driver_reports_breakdown(client, auth):
    a, b, task_ids = _setup(client, auth)
    drv = driver_headers(client, auth, a["id"])
    r = client.post("/emergencies", json={"type": "vehicle_breakdown", "description": "Engine failure",
                                          "latitude": 31.52, "longitude": 74.35}, headers=drv)
    assert r.status_code == 201
    body = r.json()
    assert body["driver_availability"] == "unavailable" and body["affected_task_ids"] == task_ids
    assert client.get(f"/drivers/{a['id']}", headers=auth).json()["availability"] == "unavailable"
    alerts = client.get("/notifications?type=emergency", headers=auth).json()
    assert len(alerts) == 1 and alerts[0]["severity"] == "critical"
    assert alerts[0]["emergency_id"] == body["emergency"]["id"]
    assert len(client.get("/emergencies/my", headers=drv).json()) == 1


def test_traffic_sets_busy(client, auth):
    a, _, _ = _setup(client, auth)
    r = client.post("/emergencies", json={"type": "heavy_traffic", "driver_id": a["id"]}, headers=auth)
    assert r.json()["driver_availability"] == "busy"


def test_admin_report_requires_driver_id(client, auth):
    assert client.post("/emergencies", json={"type": "other"}, headers=auth).status_code == 400


def test_suggest_and_reassign_flow(client, auth, small_model):
    a, b, task_ids = _setup(client, auth)
    e = client.post("/emergencies", json={"type": "vehicle_breakdown", "driver_id": a["id"]},
                    headers=auth).json()["emergency"]

    sug = client.get(f"/emergencies/{e['id']}/suggestions", headers=auth).json()
    assert [t["task"]["id"] for t in sug["tasks"]] == task_ids
    for t in sug["tasks"]:  # the reporting driver is never suggested
        assert a["id"] not in [s["driver_id"] for s in t["suggestions"]]
        assert t["suggestions"][0]["driver_id"] == b["id"]

    # tasks stay with A until the admin confirms
    assert all(t["driver_id"] == a["id"] for t in client.get("/tasks", headers=auth).json())
    moved = client.post(f"/emergencies/{e['id']}/reassign", json={"to_driver_id": b["id"]}, headers=auth)
    assert moved.status_code == 200 and {t["driver_id"] for t in moved.json()} == {b["id"]}

    detail = client.get(f"/emergencies/{e['id']}", headers=auth).json()
    assert len(detail["reassignments"]) == 2 and detail["affected_tasks"] == []
    assert client.get(f"/drivers/{a['id']}", headers=auth).json()["current_workload"] == 0
    assert client.get(f"/drivers/{b['id']}", headers=auth).json()["current_workload"] == 2
    assert len(client.get("/notifications?type=reassignment", headers=auth).json()) == 1
    assert len(client.get("/reassignments", headers=auth).json()) == 2


def test_reassign_subset_and_validation(client, auth):
    a, b, task_ids = _setup(client, auth)
    e = client.post("/emergencies", json={"type": "road_blockage", "driver_id": a["id"]}, headers=auth).json()
    eid = e["emergency"]["id"]
    assert client.post(f"/emergencies/{eid}/reassign", json={"to_driver_id": a["id"]},
                       headers=auth).status_code == 400  # same driver
    r = client.post(f"/emergencies/{eid}/reassign", json={"to_driver_id": b["id"], "task_ids": [task_ids[0]]},
                    headers=auth)
    assert [t["id"] for t in r.json()] == [task_ids[0]]
    assert client.get(f"/tasks/{task_ids[1]}", headers=auth).json()["driver_id"] == a["id"]


def test_resolve_restores_availability(client, auth):
    a, _, _ = _setup(client, auth)
    eid = client.post("/emergencies", json={"type": "vehicle_breakdown", "driver_id": a["id"]},
                      headers=auth).json()["emergency"]["id"]
    assert client.post(f"/emergencies/{eid}/resolve", headers=auth).json()["status"] == "resolved"
    assert client.get(f"/drivers/{a['id']}", headers=auth).json()["availability"] == "available"
    assert client.post(f"/emergencies/{eid}/resolve", headers=auth).status_code == 400
    assert len(client.get("/emergencies?status=resolved", headers=auth).json()) == 1


def test_manual_reassign_is_logged(client, auth):
    a, b, task_ids = _setup(client, auth)
    client.post(f"/tasks/{task_ids[0]}/assign", json={"driver_id": b["id"]}, headers=auth)
    rows = client.get(f"/reassignments?task_id={task_ids[0]}", headers=auth).json()
    assert len(rows) == 1 and rows[0]["from_driver_id"] == a["id"] and rows[0]["emergency_id"] is None
