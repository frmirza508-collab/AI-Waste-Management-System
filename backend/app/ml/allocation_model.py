from pathlib import Path

import joblib

from app.core.config import settings
from app.ml.preprocessor import DataPreprocessor
from app.ml.scenario_generator import ScenarioGenerator
from app.ml.trainer import ModelTrainer

BACKEND_DIR = Path(__file__).resolve().parents[2]


def backend_path(p: str) -> Path:
    path = Path(p)
    return path if path.is_absolute() else BACKEND_DIR / path


def train_and_save(tasks_per_scenario: int = 500, n_estimators: int = 150) -> dict:
    """Full pipeline: generate synthetic CSV -> clean -> split -> train -> evaluate -> save."""
    csv_path = backend_path(settings.ml_dataset_path)
    csv_path.parent.mkdir(parents=True, exist_ok=True)
    ScenarioGenerator(tasks_per_scenario=tasks_per_scenario).save_csv(csv_path)
    prep = DataPreprocessor()
    df = prep.clean(prep.load(csv_path))
    X_train, X_test, y_train, y_test = prep.split(df)
    trainer = ModelTrainer(n_estimators=n_estimators)
    trainer.train(X_train, y_train)
    metrics = trainer.evaluate(X_test, y_test)
    return trainer.save(backend_path(settings.ml_model_path), metrics,
                        backend_path(settings.ml_metrics_path), train_rows=len(X_train))


class DriverAllocationModel:
    """Loads the saved Random Forest (trains one first if the file is missing)."""
    _cached = None

    def __init__(self):
        path = backend_path(settings.ml_model_path)
        if not path.exists():
            train_and_save()
        bundle = joblib.load(path)
        self.model, self.features, self.info = bundle["model"], bundle["features"], bundle["info"]

    @classmethod
    def get(cls) -> "DriverAllocationModel":
        if cls._cached is None:
            cls._cached = cls()
        return cls._cached

    @classmethod
    def reload(cls):
        cls._cached = None
        return cls.get()

    def predict_scores(self, rows: list[dict]) -> list[float]:
        """Probability (0..1) that each driver is suitable."""
        if not rows:
            return []
        X = DataPreprocessor.to_frame(rows)[self.features]
        return [float(p) for p in self.model.predict_proba(X)[:, 1]]
