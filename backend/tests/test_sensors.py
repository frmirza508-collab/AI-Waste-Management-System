"""Synthetic sensor dataset, fill-level forecast model, sensor ingestion endpoint."""
import random

import pandas as pd
import pytest

from app.core.config import settings
from app.ml.fill_forecast import FORECAST_FEATURES, FillForecastModel, build_forecast_dataset, train_forecast_and_save
from app.ml.sensor_generator import RAW_COLUMNS, SensorDataGenerator, fill_from_distance
from app.models import Dustbin, FillLevelReading
from app.services import simulator
from tests.helpers import new_bin


@pytest.fixture()
def small_forecast(tmp_path, monkeypatch):
    """Tiny forecast model in a temp folder (the real one in ml/artifacts is not touched)."""
    for name, file in [("sensor_dataset_path", "raw.csv"), ("forecast_dataset_path", "ds.csv"),
                       ("forecast_model_path", "fc.joblib"), ("forecast_metrics_path", "fc.json")]:
        monkeypatch.setattr(settings, name, str(tmp_path / file))
    info = train_forecast_and_save(bins=30, days=4, n_estimators=10)
    yield info
    FillForecastModel._cached = None


def test_generator_is_repeatable_and_has_sensor_faults():
    rows = list(SensorDataGenerator(bins=20, days=3, seed=7).readings())
    again = list(SensorDataGenerator(bins=20, days=3, seed=7).readings())
    assert rows == again and len(rows) == 20 * 3 * 24
    assert list(rows[0]) == RAW_COLUMNS
    ok = [r for r in rows if r["sensor_status"] == "ok"]
    assert all(0 <= r["fill_percentage"] <= 100 for r in ok)
    assert any(r["sensor_status"] == "error" and r["fill_percentage"] is None for r in rows)
    assert any(r["collected"] == 1 for r in rows)


def test_fill_from_ultrasonic_distance():
    assert fill_from_distance(107, 240) == 0  # 240 L bin is 107 cm deep: sensor sees the bottom
    assert fill_from_distance(53.5, 240) == 50
    assert fill_from_distance(0, 240) == 100


def test_label_is_hours_until_80_percent_in_the_same_cycle():
    def row(h, fill, collected=0, status="ok"):
        return {"reading_id": h, "bin_id": 1, "timestamp": f"2026-11-01T{h:02d}:00", "area_type": "market",
                "waste_type": "Organic", "capacity_litres": 240, "ultrasonic_distance_cm": 0, "fill_percentage": fill,
                "weight_kg": 1, "temperature_c": 25, "humidity_pct": 60, "gas_ppm": 10, "battery_pct": 90,
                "sensor_status": status, "collected": collected}
    raw = pd.DataFrame([row(0, 50), row(1, 60), row(2, None, status="error"), row(3, 85),  # full at 03:00
                        row(4, 2, collected=1), row(5, 30)])  # emptied, never full again -> no label
    ds = build_forecast_dataset(raw)
    assert ds["hours_to_full"].tolist() == [3.0, 2.0]
    assert set(FORECAST_FEATURES) <= set(ds.columns)
    assert ds["fill_rate_1h"].tolist()[1] == 10.0


def test_training_metrics(small_forecast):
    info = small_forecast
    assert info["data"] == "synthetic" and "SYNTHETIC" in info["note"]
    assert info["mae_hours"] > 0 and info["dataset_rows"] == info["train_rows"] + info["test_rows"]
    assert set(info["feature_importance"]) == set(FORECAST_FEATURES)


def test_forecast_endpoint(client, auth, small_forecast):
    full = new_bin(client, auth, code="DB-FULL", fill=90)
    slow = new_bin(client, auth, code="DB-SLOW", fill=10, rate=1)
    client.post("/fill-levels/simulate", json={"hours": 1}, headers=auth)
    r = client.get("/fill-levels/forecast", headers=auth)
    assert r.status_code == 200
    items = {i["code"]: i for i in r.json()["items"]}
    assert items["DB-FULL"]["status"] == "full" and items["DB-FULL"]["predicted_hours_to_full"] == 0
    assert items["DB-SLOW"]["predicted_hours_to_full"] > 0
    assert r.json()["items"][0]["dustbin_id"] == full["id"]  # sorted: soonest first
    assert slow["area_type"] == "residential"
    assert client.get("/fill-levels/forecast/model", headers=auth).json()["model"] == "RandomForestRegressor"


def test_simulator_stores_sensor_values(db):
    b = Dustbin(code="DB-S", location="Test", capacity_litres=240, accumulation_rate=5, waste_type="Organic")
    db.add(b)
    db.commit()
    simulator.tick(db, hours=1, rng=random.Random(3))
    reading = db.query(FillLevelReading).filter_by(dustbin_id=b.id).one()
    assert reading.distance_cm is not None and reading.gas_ppm is not None and reading.battery_pct <= 100


def test_sensor_endpoint(client, auth, monkeypatch):
    b = new_bin(client, auth, code="DB-IOT")
    body = {"dustbin_code": "db-iot", "distance_cm": 9.3,  # 120 L bin is 93 cm deep -> 90%
            "temperature_c": 31, "gas_ppm": 40, "battery_pct": 88}
    assert client.post("/sensors/readings", json=body).status_code == 403  # switched off without a key

    monkeypatch.setattr(settings, "sensor_api_key", "device-secret")
    assert client.post("/sensors/readings", json=body, headers={"X-Sensor-Key": "wrong"}).status_code == 401
    r = client.post("/sensors/readings", json=body, headers={"X-Sensor-Key": "device-secret"})
    assert r.status_code == 201
    assert r.json()["fill_percentage"] == 90 and r.json()["is_simulated"] is False and r.json()["gas_ppm"] == 40
    # 90% is above the threshold -> a collection task is created at once
    tasks = client.get("/tasks", headers=auth).json()
    assert [t["dustbin_id"] for t in tasks] == [b["id"]]
    missing = client.post("/sensors/readings", json={"dustbin_code": "NOPE", "fill_percentage": 5},
                          headers={"X-Sensor-Key": "device-secret"})
    assert missing.status_code == 404


def test_device_registers_itself_with_gps(client, auth, monkeypatch, db):
    monkeypatch.setattr(settings, "sensor_api_key", "device-secret")
    key = {"X-Sensor-Key": "device-secret"}
    reg = {"device_id": "esp32-a1b2", "latitude": 31.520412, "longitude": 74.358701}
    assert client.post("/sensors/register", json=reg, headers={"X-Sensor-Key": "x"}).status_code == 401
    first = client.post("/sensors/register", json=reg, headers=key).json()
    assert first["created"] is True and first["code"].startswith("BIN-")
    again = client.post("/sensors/register", json=reg, headers=key).json()
    assert again == {**first, "created": False}  # same bin, not a duplicate

    b = client.get(f"/dustbins/{first['dustbin_id']}", headers=auth).json()
    assert b["device_id"] == "esp32-a1b2" and b["latitude"] == 31.520412 and b["fill_percentage"] == 0
    alerts = client.get("/notifications", headers=auth).json()
    assert any(first["code"] in a["title"] for a in alerts)

    # readings by device id; a GPS move over ~20 m updates the position, tiny jitter does not
    r = client.post("/sensors/readings", headers=key,
                    json={"device_id": "esp32-a1b2", "fill_percentage": 42, "latitude": 31.520450, "longitude": 74.358720})
    assert r.status_code == 201 and r.json()["is_simulated"] is False
    assert client.get(f"/dustbins/{first['dustbin_id']}", headers=auth).json()["latitude"] == 31.520412
    client.post("/sensors/readings", headers=key,
                json={"device_id": "esp32-a1b2", "fill_percentage": 43, "latitude": 31.5300, "longitude": 74.3600})
    moved = client.get(f"/dustbins/{first['dustbin_id']}", headers=auth).json()
    assert moved["latitude"] == 31.53 and moved["fill_percentage"] == 43

    # the simulator does not touch sensor bins
    client.post("/fill-levels/simulate", json={"hours": 5}, headers=auth)
    assert client.get(f"/dustbins/{first['dustbin_id']}", headers=auth).json()["fill_percentage"] == 43


def test_unknown_device_reading_registers_or_asks_for_gps(client, auth, monkeypatch):
    monkeypatch.setattr(settings, "sensor_api_key", "device-secret")
    key = {"X-Sensor-Key": "device-secret"}
    no_gps = client.post("/sensors/readings", headers=key, json={"device_id": "esp32-new", "fill_percentage": 10})
    assert no_gps.status_code == 404 and "latitude" in no_gps.json()["detail"]
    ok = client.post("/sensors/readings", headers=key,
                     json={"device_id": "esp32-new", "distance_cm": 46.5, "latitude": 31.5, "longitude": 74.3})
    assert ok.status_code == 201 and ok.json()["fill_percentage"] == 50
    bins = client.get("/dustbins", headers=auth).json()
    assert [b["device_id"] for b in bins] == ["esp32-new"]
