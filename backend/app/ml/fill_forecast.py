"""Fill-level forecast: a Random Forest REGRESSOR that predicts how many hours until a bin reaches 80%.

Pipeline (all on SYNTHETIC sensor data from SensorDataGenerator):
  raw sensor CSV -> clean (drop sensor errors, fill missing values) -> build features + label
  -> split by bin (so the test bins were never seen in training) -> train -> compare with a simple baseline -> save.
"""
import json
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.model_selection import GroupShuffleSplit

from app.core.config import settings
from app.ml.allocation_model import backend_path
from app.ml.sensor_generator import AREA_CODE, TARGET_FILL, WASTE_CODE, SensorDataGenerator

FORECAST_FEATURES = ["fill_percentage", "fill_rate_1h", "fill_rate_6h", "fill_rate_avg", "hours_since_collection",
                     "hour_of_day",
                     "day_of_week", "is_weekend", "capacity_litres", "area_type_code", "waste_type_code",
                     "temperature_c", "gas_ppm"]
FORECAST_LABEL = "hours_to_full"
FORECAST_NOTE = ("Trained and tested on SYNTHETIC sensor data from SensorDataGenerator (no real IoT sensors). "
                 "The metrics show the pipeline works; they are not a real-world validation.")


def clean_readings(raw: pd.DataFrame) -> pd.DataFrame:
    """Drop faulty ultrasonic readings and fill missing temperature/humidity from the same bin."""
    df = raw[raw["sensor_status"] == "ok"].dropna(subset=["fill_percentage"]).copy()
    df["timestamp"] = pd.to_datetime(df["timestamp"])
    df = df.sort_values(["bin_id", "timestamp"])
    for col in ["temperature_c", "humidity_pct", "gas_ppm"]:
        df[col] = df.groupby("bin_id")[col].transform(lambda s: s.interpolate(limit_direction="both"))
        df[col] = df[col].fillna(df[col].median())
    return df


def build_forecast_dataset(raw: pd.DataFrame) -> pd.DataFrame:
    """One row per reading below 80% with its features and the label hours_to_full.
    Rows where the bin was emptied before it reached 80% (or the data ended) have no label and are left out."""
    df = clean_readings(raw)
    rows = []
    for bin_id, g in df.groupby("bin_id", sort=False):
        recs = g.to_dict("records")
        # label: walk backwards, remembering when the bin next reaches 80% within the same fill cycle
        labels, next_full = [None] * len(recs), None
        for i in range(len(recs) - 1, -1, -1):
            r = recs[i]
            if r["fill_percentage"] >= TARGET_FILL:
                next_full = r["timestamp"]
            elif next_full is not None:
                labels[i] = (next_full - r["timestamp"]).total_seconds() / 3600
            if r["collected"] == 1:  # this reading starts a new cycle; earlier rows belong to the previous one
                next_full = None
        # features: walk forwards inside each fill cycle
        cycle = []
        for r, label in zip(recs, labels):
            if r["collected"] == 1:
                cycle = []
            cycle.append(r)
            if label is None:
                continue
            rows.append({**live_style_features(cycle, r), "bin_id": bin_id, FORECAST_LABEL: round(label, 2)})
    return pd.DataFrame(rows)


def _rate(cycle: list[dict], hours: int) -> float:
    """Average fill increase per hour over the last `hours` hours of this cycle."""
    now = cycle[-1]
    for old in reversed(cycle[:-1]):
        gap = (now["timestamp"] - old["timestamp"]).total_seconds() / 3600
        if gap >= hours or old is cycle[0]:
            return max(0.0, (now["fill_percentage"] - old["fill_percentage"]) / gap) if gap > 0 else 0.0
    return 0.0


def avg_rate(fill: float, hours_since_collection: float) -> float:
    """Average fill speed since the bin was last emptied (% per hour)."""
    return fill / max(hours_since_collection, 1.0)


def live_style_features(cycle: list[dict], r: dict) -> dict:
    t = r["timestamp"]
    since = (t - cycle[0]["timestamp"]).total_seconds() / 3600
    return {"fill_percentage": r["fill_percentage"], "fill_rate_1h": round(_rate(cycle, 1), 3),
            "fill_rate_6h": round(_rate(cycle, 6), 3), "fill_rate_avg": round(avg_rate(r["fill_percentage"], since), 3),
            "hours_since_collection": round(since, 1),
            "hour_of_day": t.hour, "day_of_week": t.weekday(), "is_weekend": int(t.weekday() >= 5),
            "capacity_litres": r["capacity_litres"], "area_type_code": AREA_CODE.get(r["area_type"], 0),
            "waste_type_code": WASTE_CODE.get(r["waste_type"], 0),
            "temperature_c": r["temperature_c"], "gas_ppm": r["gas_ppm"]}


def baseline_hours(X: pd.DataFrame) -> np.ndarray:
    """Simple rule without ML: (80 - fill) / average fill speed since the last emptying."""
    rate = X["fill_rate_avg"].clip(lower=0.1)
    return ((TARGET_FILL - X["fill_percentage"]).clip(lower=0) / rate).clip(upper=200).to_numpy()


def train_forecast_and_save(bins: int = 500, days: int = 10, n_estimators: int = 80) -> dict:
    raw_path = backend_path(settings.sensor_dataset_path)
    ds_path = backend_path(settings.forecast_dataset_path)
    SensorDataGenerator(bins=bins, days=days).save_csv(raw_path)
    raw = pd.read_csv(raw_path)
    data = build_forecast_dataset(raw)
    data.to_csv(ds_path, index=False)

    split = GroupShuffleSplit(n_splits=1, test_size=0.2, random_state=42)
    train_idx, test_idx = next(split.split(data, groups=data["bin_id"]))
    train, test = data.iloc[train_idx], data.iloc[test_idx]
    model = RandomForestRegressor(n_estimators=n_estimators, max_depth=14, min_samples_leaf=15,
                                  random_state=42, n_jobs=-1)
    model.fit(train[FORECAST_FEATURES], train[FORECAST_LABEL])

    y, pred, base = test[FORECAST_LABEL].to_numpy(), model.predict(test[FORECAST_FEATURES]), baseline_hours(test)
    soon_true, soon_pred = y <= 6, pred <= 6
    tp = int((soon_true & soon_pred).sum())
    info = {
        "model": "RandomForestRegressor", "target": f"hours until fill reaches {TARGET_FILL:.0f}%",
        "mae_hours": round(float(mean_absolute_error(y, pred)), 3),
        "rmse_hours": round(float(np.sqrt(mean_squared_error(y, pred))), 3),
        "r2": round(float(r2_score(y, pred)), 4),
        "baseline_mae_hours": round(float(mean_absolute_error(y, base)), 3),
        "within_2h": round(float((np.abs(y - pred) <= 2).mean()), 4),
        "full_within_6h_precision": round(tp / max(int(soon_pred.sum()), 1), 4),
        "full_within_6h_recall": round(tp / max(int(soon_true.sum()), 1), 4),
        "feature_importance": {f: round(float(v), 4) for f, v in zip(FORECAST_FEATURES, model.feature_importances_)},
        "raw_readings": int(len(raw)), "sensor_errors": int((raw["sensor_status"] == "error").sum()),
        "dataset_rows": int(len(data)), "train_rows": int(len(train)), "test_rows": int(len(test)),
        "bins": bins, "days": days, "split": "by bin (test bins never seen in training)",
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "data": "synthetic",
        "note": FORECAST_NOTE,
    }
    medians = {c: float(train[c].median()) for c in ["temperature_c", "gas_ppm"]}
    model_path = backend_path(settings.forecast_model_path)
    model_path.parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": model, "features": FORECAST_FEATURES, "medians": medians, "info": info},
                model_path, compress=3)
    backend_path(settings.forecast_metrics_path).write_text(json.dumps(info, indent=2))
    FillForecastModel._cached = None
    return info


class FillForecastModel:
    """Loads the saved forecast model (trains one first if the file is missing)."""
    _cached = None

    def __init__(self):
        path = backend_path(settings.forecast_model_path)
        if not path.exists():
            train_forecast_and_save()
        bundle = joblib.load(path)
        self.model, self.features = bundle["model"], bundle["features"]
        self.medians, self.info = bundle["medians"], bundle["info"]

    @classmethod
    def get(cls) -> "FillForecastModel":
        if cls._cached is None:
            cls._cached = cls()
        return cls._cached

    def predict_hours(self, rows: list[dict]) -> list[float]:
        if not rows:
            return []
        X = pd.DataFrame(rows)[self.features]
        for col, value in self.medians.items():
            X[col] = X[col].fillna(value)
        return [round(max(0.0, float(h)), 1) for h in self.model.predict(X)]
