"""Drivers and vehicles CRUD."""


def test_driver_crud_and_code(client, auth):
    a = client.post("/drivers", json={"name": "Ali Khan", "phone": "0301"}, headers=auth).json()
    b = client.post("/drivers", json={"name": "Bilal Ahmed"}, headers=auth).json()
    assert a["code"] == "DRV-001" and b["code"] == "DRV-002"
    r = client.patch(f"/drivers/{a['id']}", json={"phone": "0333"}, headers=auth)
    assert r.json()["phone"] == "0333"
    assert len(client.get("/drivers?search=bilal", headers=auth).json()) == 1
    assert client.delete(f"/drivers/{b['id']}", headers=auth).status_code == 200
    assert client.get(f"/drivers/{b['id']}", headers=auth).status_code == 404


def test_driver_availability(client, auth):
    d = client.post("/drivers", json={"name": "Ali Khan"}, headers=auth).json()
    r = client.patch(f"/drivers/{d['id']}/availability", json={"availability": "unavailable"}, headers=auth)
    assert r.json()["availability"] == "unavailable"
    assert len(client.get("/drivers?availability=available", headers=auth).json()) == 0


def test_vehicle_crud(client, auth):
    v = client.post("/vehicles", json={"plate_number": "lea-123", "capacity_kg": 2000}, headers=auth)
    assert v.status_code == 201 and v.json()["plate_number"] == "LEA-123"
    vid = v.json()["id"]
    assert client.post("/vehicles", json={"plate_number": "LEA-123"}, headers=auth).status_code == 409
    assert client.patch(f"/vehicles/{vid}", json={"status": "maintenance"}, headers=auth).json()["status"] == "maintenance"
    assert len(client.get("/vehicles?search=lea", headers=auth).json()) == 1
    assert client.delete(f"/vehicles/{vid}", headers=auth).status_code == 200


def test_vehicle_assigned_to_one_driver_only(client, auth):
    v = client.post("/vehicles", json={"plate_number": "LEA-500"}, headers=auth).json()
    d1 = client.post("/drivers", json={"name": "Ali", "vehicle_id": v["id"]}, headers=auth)
    assert d1.status_code == 201 and d1.json()["vehicle"]["plate_number"] == "LEA-500"
    d2 = client.post("/drivers", json={"name": "Bilal", "vehicle_id": v["id"]}, headers=auth)
    assert d2.status_code == 409
    assert client.post("/drivers", json={"name": "Xavi", "vehicle_id": 999}, headers=auth).status_code == 404
