import pandas as pd
from sklearn.model_selection import train_test_split

from app.ml.features import FEATURES, LABEL


class DataPreprocessor:
    """Loads the CSV, checks/cleans the columns and splits train/test."""

    def load(self, path) -> pd.DataFrame:
        df = pd.read_csv(path)
        missing = [c for c in FEATURES + [LABEL] if c not in df.columns]
        if missing:
            raise ValueError(f"Dataset is missing columns: {missing}")
        return df

    def clean(self, df: pd.DataFrame) -> pd.DataFrame:
        df = df.drop_duplicates().copy()
        for col in FEATURES:
            df[col] = pd.to_numeric(df[col], errors="coerce")
            df[col] = df[col].fillna(df[col].median())
        df["dustbin_fill_percentage"] = df["dustbin_fill_percentage"].clip(0, 100)
        df["driver_completion_rate"] = df["driver_completion_rate"].clip(0, 1)
        df["distance_km"] = df["distance_km"].clip(lower=0)
        return df

    def split(self, df: pd.DataFrame, test_size: float = 0.2, seed: int = 42):
        X, y = df[FEATURES], df[LABEL].astype(int)
        return train_test_split(X, y, test_size=test_size, random_state=seed, stratify=y)

    @staticmethod
    def to_frame(rows: list[dict]) -> pd.DataFrame:
        """Live feature dicts -> DataFrame in the training column order."""
        return pd.DataFrame(rows, columns=FEATURES)
