from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./waste.db"
    secret_key: str = "dev-only-secret-change-me"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    reset_token_expire_minutes: int = 15
    bcrypt_rounds: int = 12  # tests use a lower value to run faster

    first_admin_email: str = "admin@example.com"
    first_admin_password: str = "Admin@12345"
    first_admin_name: str = "System Admin"

    # dustbin simulation (these are the defaults; the admin can change them in SystemSettings)
    fill_threshold: float = 80.0
    simulator_autorun: bool = False
    simulator_interval_seconds: int = 60
    simulator_hours_per_tick: float = 1.0

    # only for development/tests: return the reset token in the API response
    dev_return_reset_token: bool = False

    # CORS origins for the React dashboard (comma separated)
    cors_origins: str = "http://localhost:5173,http://localhost:3000"
    # also allowed: the dashboard and driver web app on GitHub Pages, and any dashboard on Render
    # (the API uses bearer tokens, not cookies)
    cors_origin_regex: str = r"https://([a-z0-9-]+\.onrender\.com|frmirza508-collab\.github\.io)"

    # depot (start/end point of routes) - default is Lahore city centre
    depot_latitude: float = 31.5204
    depot_longitude: float = 74.3587

    # optional Google Maps key; when empty, haversine distances are used
    google_maps_api_key: str = ""

    # ML model files (relative to the backend folder)
    ml_dataset_path: str = "ml/data/allocation_dataset.csv"
    ml_model_path: str = "ml/artifacts/driver_allocation_rf.joblib"
    ml_metrics_path: str = "ml/artifacts/metrics.json"

    # fill-level forecast model trained on synthetic sensor data
    sensor_dataset_path: str = "ml/data/sensor_readings.csv"
    forecast_dataset_path: str = "ml/data/fill_forecast_dataset.csv"
    forecast_model_path: str = "ml/artifacts/fill_forecast_rf.joblib"
    forecast_metrics_path: str = "ml/artifacts/fill_forecast_metrics.json"

    # key that a real smart-bin device sends in the X-Sensor-Key header; empty = sensor endpoint switched off
    sensor_api_key: str = ""


settings = Settings()
