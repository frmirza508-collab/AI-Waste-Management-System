from tests.helpers import driver_headers, fill, new_bin, new_driver


def test_threshold_creates_one_task_and_alert(client, auth):
    b = new_bin(client, auth)
    fill(client, auth, b["id"], 85)
    fill(client, auth, b["id"], 90)  # still full: no duplicate
    tasks = client.get("/tasks", headers=auth).json()
    assert len(tasks) == 1 and tasks[0]["status"] == "pending" and tasks[0]["dustbin"]["code"] == "DB-0101"
    alerts = client.get("/notifications?type=threshold", headers=auth).json()
    assert len(alerts) == 1 and alerts[0]["task_id"] == tasks[0]["id"]
    assert client.get("/notifications/unread-count", headers=auth).json()["unread"] == 1


def test_below_threshold_no_task(client, auth):
    b = new_bin(client, auth)
    fill(client, auth, b["id"], 50)
    assert client.get("/tasks", headers=auth).json() == []


def test_simulator_tick_creates_tasks(client, auth):
    new_bin(client, auth, "DB-1", fill=78, rate=10)
    new_bin(client, auth, "DB-2", fill=10, rate=1)
    client.post("/fill-levels/simulate", json={"hours": 1}, headers=auth)
    tasks = client.get("/tasks", headers=auth).json()
    assert [t["dustbin"]["code"] for t in tasks] == ["DB-1"]


def test_high_priority_when_almost_full(client, auth):
    b = new_bin(client, auth)
    fill(client, auth, b["id"], 97)
    assert client.get("/tasks", headers=auth).json()[0]["priority"] == "high"


def test_assign_start_complete_flow(client, auth):
    b = new_bin(client, auth)
    d = new_driver(client, auth)
    fill(client, auth, b["id"], 85)
    task = client.get("/tasks", headers=auth).json()[0]
    r = client.post(f"/tasks/{task['id']}/assign", json={"driver_id": d["id"]}, headers=auth)
    assert r.json()["status"] == "assigned"
    assert client.get(f"/drivers/{d['id']}", headers=auth).json()["current_workload"] == 1

    drv = driver_headers(client, auth, d["id"])
    assert len(client.get("/tasks/my", headers=drv).json()) == 1
    assert client.post(f"/tasks/{task['id']}/start", headers=drv).json()["status"] == "in_progress"
    assert client.post(f"/tasks/{task['id']}/complete", headers=drv).json()["status"] == "completed"
    assert client.get(f"/dustbins/{b['id']}", headers=auth).json()["fill_percentage"] == 0
    assert client.get(f"/drivers/{d['id']}", headers=auth).json()["current_workload"] == 0
    # after emptying, a new threshold breach creates a new task
    fill(client, auth, b["id"], 82)
    assert len(client.get("/tasks?open_only=true", headers=auth).json()) == 1


def test_cannot_assign_unavailable_driver(client, auth):
    b = new_bin(client, auth)
    d = new_driver(client, auth)
    client.patch(f"/drivers/{d['id']}/availability", json={"availability": "unavailable"}, headers=auth)
    fill(client, auth, b["id"], 85)
    tid = client.get("/tasks", headers=auth).json()[0]["id"]
    assert client.post(f"/tasks/{tid}/assign", json={"driver_id": d["id"]}, headers=auth).status_code == 400


def test_cancel_and_filters(client, auth):
    b = new_bin(client, auth)
    t = client.post("/tasks", json={"dustbin_id": b["id"], "priority": "low"}, headers=auth)
    assert t.status_code == 201
    assert client.post("/tasks", json={"dustbin_id": b["id"]}, headers=auth).status_code == 409
    r = client.post(f"/tasks/{t.json()['id']}/cancel", json={"reason": "duplicate"}, headers=auth)
    assert r.json()["status"] == "cancelled"
    assert client.post(f"/tasks/{t.json()['id']}/cancel", headers=auth).status_code == 400
    assert len(client.get("/tasks?status=cancelled", headers=auth).json()) == 1
    assert client.get("/tasks?status=pending", headers=auth).json() == []


def test_driver_cannot_touch_other_tasks(client, auth):
    b = new_bin(client, auth)
    d1, d2 = new_driver(client, auth, "Ali"), new_driver(client, auth, "Bilal")
    t = client.post("/tasks", json={"dustbin_id": b["id"]}, headers=auth).json()
    client.post(f"/tasks/{t['id']}/assign", json={"driver_id": d1["id"]}, headers=auth)
    other = driver_headers(client, auth, d2["id"], "b@test.com")
    assert client.post(f"/tasks/{t['id']}/start", headers=other).status_code == 403


def test_notifications_read(client, auth):
    b = new_bin(client, auth)
    fill(client, auth, b["id"], 90)
    a = client.get("/notifications", headers=auth).json()[0]
    assert client.post(f"/notifications/{a['id']}/read", headers=auth).json()["is_read"] is True
    fill(client, auth, new_bin(client, auth, "DB-2")["id"], 90)
    client.post("/notifications/read-all", headers=auth)
    assert client.get("/notifications/unread-count", headers=auth).json()["unread"] == 0


def test_new_full_bin_and_reactivated_bin_get_tasks(client, auth):
    new_bin(client, auth, "DB-1", fill=90)
    assert len(client.get("/tasks", headers=auth).json()) == 1
    b = new_bin(client, auth, "DB-2", fill=10)
    client.post(f"/dustbins/{b['id']}/deactivate", headers=auth)
    fill(client, auth, b["id"], 95)  # inactive bins are ignored
    assert len(client.get("/tasks", headers=auth).json()) == 1
    client.post(f"/dustbins/{b['id']}/activate", headers=auth)
    assert len(client.get("/tasks", headers=auth).json()) == 2
