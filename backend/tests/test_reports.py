from tests.helpers import fill, new_bin, new_driver


def test_settings_get_and_update(client, auth):
    s = client.get("/settings", headers=auth).json()
    assert s["fill_threshold"] == 80
    r = client.put("/settings", json={"fill_threshold": 60, "simulator_enabled": True}, headers=auth)
    assert r.json()["fill_threshold"] == 60 and r.json()["simulator_enabled"] is True
    assert client.put("/settings", json={"fill_threshold": 150}, headers=auth).status_code == 422


def test_lower_threshold_creates_tasks(client, auth):
    b = new_bin(client, auth)
    fill(client, auth, b["id"], 65)
    assert client.get("/tasks", headers=auth).json() == []
    client.put("/settings", json={"fill_threshold": 60}, headers=auth)
    assert len(client.get("/tasks", headers=auth).json()) == 1
    assert client.get(f"/dustbins/{b['id']}", headers=auth).json()["needs_collection"] is True


def test_summary(client, auth):
    b1, b2 = new_bin(client, auth, "DB-1"), new_bin(client, auth, "DB-2")
    new_driver(client, auth)
    fill(client, auth, b1["id"], 90)
    fill(client, auth, b2["id"], 30)
    s = client.get("/reports/summary", headers=auth).json()
    assert s["total_dustbins"] == 2 and s["full_dustbins"] == 1 and s["average_fill"] == 60
    assert s["available_drivers"] == 1 and s["tasks_by_status"]["pending"] == 1
    assert s["unread_notifications"] == 1


def test_history_performance_emergencies(client, auth):
    d = new_driver(client, auth)
    b = new_bin(client, auth)
    fill(client, auth, b["id"], 90)
    tid = client.get("/tasks", headers=auth).json()[0]["id"]
    client.post(f"/tasks/{tid}/assign", json={"driver_id": d["id"]}, headers=auth)
    client.post(f"/tasks/{tid}/complete", headers=auth)
    client.post("/emergencies", json={"type": "heavy_traffic", "driver_id": d["id"]}, headers=auth)

    h = client.get("/reports/collection-history?days=7", headers=auth).json()
    assert len(h["days"]) == 7 and h["days"][-1]["created"] == 1 and h["days"][-1]["completed"] == 1
    assert h["recent_completed"][0]["id"] == tid
    perf = client.get("/reports/driver-performance", headers=auth).json()[0]
    assert perf["completed"] == 1 and perf["emergencies"] == 1 and perf["completion_rate"] == 1
    e = client.get("/reports/emergency-stats", headers=auth).json()
    assert e["total"] == 1 and e["open"] == 1 and e["by_type"]["heavy_traffic"] == 1


def test_fill_distribution(client, auth):
    for i, v in enumerate([10, 40, 95]):
        fill(client, auth, new_bin(client, auth, f"DB-{i}")["id"], v)
    buckets = {b["range"]: b["count"] for b in client.get("/reports/fill-distribution", headers=auth).json()}
    assert buckets["0-25%"] == 1 and buckets["25-50%"] == 1 and buckets["90-100%"] == 1
