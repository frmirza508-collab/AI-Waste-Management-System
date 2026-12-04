"""Generate the synthetic dataset and train the driver-allocation Random Forest.
Run from the backend folder:  .venv/Scripts/python -m scripts.train_model"""
import json

import pandas as pd

from app.core.config import settings
from app.ml.allocation_model import backend_path, train_and_save


def main():
    info = train_and_save()
    df = pd.read_csv(backend_path(settings.ml_dataset_path))
    print(f"Dataset: {len(df)} rows, {df['scenario'].nunique()} scenarios, "
          f"suitable share {df['suitable'].mean():.1%} -> {settings.ml_dataset_path}")
    print(json.dumps({k: info[k] for k in ("accuracy", "precision", "recall", "f1", "confusion_matrix")}, indent=2))
    print("NOTE:", info["note"])


if __name__ == "__main__":
    main()
