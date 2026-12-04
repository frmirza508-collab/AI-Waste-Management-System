import pytest

from app.core.config import settings
from app.ml.allocation_model import DriverAllocationModel, train_and_save
from app.ml.features import FEATURES, LABEL
from app.ml.preprocessor import DataPreprocessor
from app.ml.scenario_generator import SCENARIOS, ScenarioGenerator
from tests.helpers import fill, new_bin, new_driver


@pytest.fixture()
def small_model(tmp_path, monkeypatch):
    """Train a tiny model in a temp folder so tests are fast and do not touch ml/artifacts."""
    monkeypatch.setattr(settings, "ml_dataset_path", str(tmp_path / "data.csv"))
    monkeypatch.setattr(settings, "ml_model_path", str(tmp_path / "model.joblib"))
    monkeypatch.setattr(settings, "ml_metrics_path", str(tmp_path / "metrics.json"))
    info = train_and_save(tasks_per_scenario=20, n_estimators=20)
    DriverAllocationModel.reload()
    yield info
    DriverAllocationModel._cached = None


def test_generator_has_12_scenarios_and_columns():
    df = ScenarioGenerator(tasks_per_scenario=10).generate()
    assert len(SCENARIOS) == 12 and df["scenario"].nunique() == 12
    assert len(df) == 12 * 10 * 6
    for col in ["driver_id", "task_id", *FEATURES, LABEL]:
        assert col in df.columns
    assert 0.2 < df[LABEL].mean() < 0.8  # both classes present


def test_default_is_500_cases_per_scenario():
    assert ScenarioGenerator().tasks_per_scenario >= 500


def test_unavailable_or_emergency_never_suitable():
    df = ScenarioGenerator(tasks_per_scenario=30).generate()
    bad = df[(df.driver_availability == 0) | (df.emergency_status == 1)]
    assert len(bad) > 0 and bad[LABEL].sum() == 0


def test_preprocessor_split_is_stratified():
    prep = DataPreprocessor()
    df = prep.clean(ScenarioGenerator(tasks_per_scenario=20).generate())
    X_train, X_test, y_train, y_test = prep.split(df)
    assert list(X_train.columns) == FEATURES
    assert abs(y_train.mean() - y_test.mean()) < 0.05


def test_training_metrics(small_model):
    for key in ("accuracy", "precision", "recall", "f1"):
        assert 0 <= small_model[key] <= 1
    assert len(small_model["confusion_matrix"]) == 2
    assert small_model["data"] == "synthetic" and "not a real-world validation" in small_model["note"]


def test_suggestions_ranked_and_exclude_unavailable(client, auth, small_model):
    v1 = client.post("/vehicles", json={"plate_number": "LEA-1", "capacity_kg": 3000}, headers=auth).json()
    v2 = client.post("/vehicles", json={"plate_number": "LEA-2", "capacity_kg": 3000}, headers=auth).json()
    v3 = client.post("/vehicles", json={"plate_number": "LEA-3", "capacity_kg": 3000}, headers=auth).json()
    near = new_driver(client, auth, "Near Driver", lat=31.501, lng=74.331, vehicle_id=v1["id"])
    far = new_driver(client, auth, "Far Driver", lat=31.70, lng=74.60, vehicle_id=v2["id"])
    off = new_driver(client, auth, "Off Driver", lat=31.50, lng=74.33, vehicle_id=v3["id"])
    client.patch(f"/drivers/{off['id']}/availability", json={"availability": "unavailable"}, headers=auth)
    b = new_bin(client, auth, lat=31.50, lng=74.33)
    fill(client, auth, b["id"], 90)
    task = client.get("/tasks", headers=auth).json()[0]

    r = client.get(f"/allocation/tasks/{task['id']}/suggestions", headers=auth).json()
    ids = [s["driver_id"] for s in r["suggestions"]]
    assert off["id"] not in ids and set(ids) == {near["id"], far["id"]}
    assert ids[0] == near["id"]  # closer driver ranked first
    assert r["suggestions"][0]["score"] >= r["suggestions"][1]["score"]
    assert "synthetic" in r["note"].lower()
    # nothing is assigned until the admin confirms
    assert client.get(f"/tasks/{task['id']}", headers=auth).json()["status"] == "pending"
    client.post(f"/tasks/{task['id']}/assign", json={"driver_id": ids[0]}, headers=auth)
    assert client.get(f"/tasks/{task['id']}", headers=auth).json()["driver_id"] == near["id"]


def test_model_info_endpoint(client, auth, small_model):
    info = client.get("/allocation/model", headers=auth).json()
    assert info["model"] == "RandomForestClassifier" and info["data"] == "synthetic"
