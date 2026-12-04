"""Test setup: in-memory SQLite shared through StaticPool, get_db overridden."""
import os

os.environ["BCRYPT_ROUNDS"] = "4"  # faster hashing in tests (set before app imports)
os.environ["SIMULATOR_AUTORUN"] = "false"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.security import hash_password
from app.ml.allocation_model import DriverAllocationModel, train_and_save
from app.database import Base, get_db
from app.main import app
from app.models import AccountStatus, Role, User

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)

ADMIN_EMAIL = "admin@test.com"
DRIVER_EMAIL = "driver@test.com"
PASSWORD = "Passw0rd!"


def override_get_db():
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture()
def db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    session = TestingSession()
    yield session
    session.close()


@pytest.fixture()
def client(db):
    # no "with" block, so the app lifespan (real DB, simulator loop) is not started
    return TestClient(app)


def make_user(db, email, role, status=AccountStatus.active, name="Test User"):
    u = User(name=name, email=email, password_hash=hash_password(PASSWORD), role=role, status=status)
    db.add(u)
    db.commit()
    return u


def login(client, email, interface="admin", password=PASSWORD):
    return client.post("/auth/login", json={"email": email, "password": password, "interface": interface})


@pytest.fixture()
def admin(db):
    return make_user(db, ADMIN_EMAIL, Role.admin, name="Admin")


@pytest.fixture()
def auth(client, admin):
    """Authorization header for the admin."""
    token = login(client, ADMIN_EMAIL).json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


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
