import random

from app.models import Dustbin
from app.services import simulator

BIN = {"code": "db-0101", "location": "Model Town Block A", "latitude": 31.48, "longitude": 74.32,
       "accumulation_rate": 10}


def test_dustbin_crud(client, auth):
    r = client.post("/dustbins", json=BIN, headers=auth)
    assert r.status_code == 201 and r.json()["code"] == "DB-0101"
    bid = r.json()["id"]
    assert client.post("/dustbins", json=BIN, headers=auth).status_code == 409
    assert client.patch(f"/dustbins/{bid}", json={"location": "Gulberg"}, headers=auth).json()["location"] == "Gulberg"
    assert len(client.get("/dustbins?search=gulberg", headers=auth).json()) == 1
    assert client.delete(f"/dustbins/{bid}", headers=auth).status_code == 200
    assert client.get(f"/dustbins/{bid}", headers=auth).status_code == 404


def test_invalid_coordinates_rejected(client, auth):
    assert client.post("/dustbins", json={**BIN, "latitude": 200}, headers=auth).status_code == 422


def test_activate_deactivate(client, auth):
    bid = client.post("/dustbins", json=BIN, headers=auth).json()["id"]
    assert client.post(f"/dustbins/{bid}/deactivate", headers=auth).json()["status"] == "inactive"
    assert client.post(f"/dustbins/{bid}/activate", headers=auth).json()["status"] == "active"


def test_manual_fill_level_and_needs_collection(client, auth):
    bid = client.post("/dustbins", json=BIN, headers=auth).json()["id"]
    r = client.put(f"/dustbins/{bid}/fill-level", json={"fill_percentage": 85}, headers=auth)
    assert r.json()["needs_collection"] is True
    latest = client.get("/fill-levels/latest", headers=auth).json()
    assert latest[0]["needs_collection"] is True and latest[0]["last_reading_at"]
    readings = client.get(f"/dustbins/{bid}/readings", headers=auth).json()
    assert readings[0]["fill_percentage"] == 85 and readings[0]["is_simulated"] is False


def test_simulate_endpoint(client, auth):
    bid = client.post("/dustbins", json=BIN, headers=auth).json()["id"]
    client.put(f"/dustbins/{bid}/fill-level", json={"fill_percentage": 75}, headers=auth)
    r = client.post("/fill-levels/simulate", json={"hours": 1}, headers=auth).json()
    assert r["bins_updated"] == 1 and r["bins_above_threshold"] == ["DB-0101"]


def test_new_bin_starts_empty_and_ignores_starting_fill(client, auth):
    r = client.post("/dustbins", json={**BIN, "fill_percentage": 90}, headers=auth).json()
    assert r["fill_percentage"] == 0 and r["needs_collection"] is False
    readings = client.get(f"/dustbins/{r['id']}/readings", headers=auth).json()
    assert len(readings) == 1 and readings[0]["is_simulated"] is True


def test_simulator_uses_each_bins_accumulation_rate(client, auth):
    slow = client.post("/dustbins", json={**BIN, "code": "SLOW", "accumulation_rate": 1}, headers=auth).json()
    fast = client.post("/dustbins", json={**BIN, "code": "FAST", "accumulation_rate": 20}, headers=auth).json()
    client.post("/fill-levels/simulate", json={"hours": 2}, headers=auth)
    levels = {x["code"]: x for x in client.get("/fill-levels/latest", headers=auth).json()}
    assert 1.8 <= levels["SLOW"]["fill_percentage"] <= 2.2  # rate x hours, +/-10% noise
    assert 36 <= levels["FAST"]["fill_percentage"] <= 44
    assert levels["FAST"]["is_simulated"] is True and levels["FAST"]["accumulation_rate"] == 20
    assert slow["id"] != fast["id"]


def test_needs_collection_at_exact_threshold(client, auth):
    bid = client.post("/dustbins", json=BIN, headers=auth).json()["id"]
    client.put(f"/dustbins/{bid}/fill-level", json={"fill_percentage": 79.9}, headers=auth)
    assert client.get("/fill-levels/latest", headers=auth).json()[0]["needs_collection"] is False
    client.put(f"/dustbins/{bid}/fill-level", json={"fill_percentage": 80}, headers=auth)
    row = client.get("/fill-levels/latest", headers=auth).json()[0]
    assert row["needs_collection"] is True and row["threshold"] == 80


def test_inactive_bins_hidden_from_latest(client, auth):
    bid = client.post("/dustbins", json=BIN, headers=auth).json()["id"]
    client.post(f"/dustbins/{bid}/deactivate", headers=auth)
    assert client.get("/fill-levels/latest", headers=auth).json() == []


def test_simulator_skips_inactive_and_caps_at_100(db):
    active = Dustbin(code="A", location="x", accumulation_rate=60, fill_percentage=70)
    off = Dustbin(code="B", location="y", accumulation_rate=60, fill_percentage=10, status="inactive")
    db.add_all([active, off])
    db.commit()
    count, above = simulator.tick(db, hours=1, rng=random.Random(1))
    assert count == 1 and above == ["A"]
    assert active.fill_percentage == 100 and off.fill_percentage == 10
