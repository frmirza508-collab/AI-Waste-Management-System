from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./waste.db"
    secret_key: str = "dev-only-secret-change-me"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    reset_token_expire_minutes: int = 15

    first_admin_email: str = "admin@example.com"
    first_admin_password: str = "Admin@12345"
    first_admin_name: str = "System Admin"

    # dustbin simulation
    fill_threshold: float = 80.0
    simulator_autorun: bool = False
    simulator_interval_seconds: int = 60
    simulator_hours_per_tick: float = 1.0

    # only for development/tests: return the reset token in the API response
    dev_return_reset_token: bool = False


settings = Settings()
