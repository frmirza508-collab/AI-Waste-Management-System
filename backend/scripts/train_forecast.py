"""Generate the synthetic sensor datasets and train the fill-level forecast Random Forest.
Run from the backend folder:  .venv/Scripts/python -m scripts.train_forecast"""
import json

from app.core.config import settings
from app.ml.fill_forecast import train_forecast_and_save


def main():
    info = train_forecast_and_save()
    print(f"Raw sensor readings: {info['raw_readings']} ({info['bins']} bins x {info['days']} days, hourly), "
          f"{info['sensor_errors']} faulty -> {settings.sensor_dataset_path}")
    print(f"Forecast dataset: {info['dataset_rows']} rows -> {settings.forecast_dataset_path}")
    keys = ("mae_hours", "rmse_hours", "r2", "baseline_mae_hours", "within_2h",
            "full_within_6h_precision", "full_within_6h_recall")
    print(json.dumps({k: info[k] for k in keys}, indent=2))
    print("NOTE:", info["note"])


if __name__ == "__main__":
    main()
