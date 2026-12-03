from app.core.config import settings
from app.models import AccountStatus, Role
from tests.conftest import ADMIN_EMAIL, DRIVER_EMAIL, PASSWORD, login, make_user


# ----- login decision table -----
def test_login_admin_ok(client, admin):
    r = login(client, ADMIN_EMAIL)
    assert r.status_code == 200
    assert r.json()["role"] == "admin" and r.json()["access_token"]


def test_login_wrong_password_401(client, admin):
    assert login(client, ADMIN_EMAIL, password="Wrong1234").status_code == 401


def test_login_unknown_email_401(client, db):
    assert login(client, "nobody@test.com").status_code == 401


def test_suspended_checked_before_role(client, db):
    # suspended driver trying the admin interface -> suspended wins over role mismatch
    make_user(db, DRIVER_EMAIL, Role.driver, status=AccountStatus.suspended)
    r = login(client, DRIVER_EMAIL, interface="admin")
    assert r.status_code == 403 and r.json()["detail"] == "Account suspended"


def test_invalid_credentials_checked_before_suspended(client, db):
    make_user(db, DRIVER_EMAIL, Role.driver, status=AccountStatus.suspended)
    assert login(client, DRIVER_EMAIL, interface="driver", password="Wrong1234").status_code == 401


def test_driver_on_admin_interface_denied(client, db):
    make_user(db, DRIVER_EMAIL, Role.driver)
    r = login(client, DRIVER_EMAIL, interface="admin")
    assert r.status_code == 403 and r.json()["detail"] == "Access denied"


def test_admin_on_driver_interface_denied(client, admin):
    r = login(client, ADMIN_EMAIL, interface="driver")
    assert r.status_code == 403 and r.json()["detail"] == "Access denied"


def test_driver_login_ok(client, db):
    make_user(db, DRIVER_EMAIL, Role.driver)
    assert login(client, DRIVER_EMAIL, interface="driver").json()["role"] == "driver"


# ----- sessions -----
def test_me_and_logout(client, auth):
    assert client.get("/auth/me", headers=auth).json()["email"] == ADMIN_EMAIL
    assert client.post("/auth/logout", headers=auth).status_code == 200
    assert client.get("/auth/me", headers=auth).status_code == 401  # jti revoked


def test_no_token_401(client, db):
    assert client.get("/auth/me").status_code == 401


def test_suspended_token_rejected(client, db, auth, admin):
    admin.status = AccountStatus.suspended
    db.commit()
    assert client.get("/auth/me", headers=auth).status_code == 403


def test_change_password(client, auth):
    r = client.post("/auth/change-password", headers=auth,
                    json={"current_password": "bad", "new_password": "NewPassw0rd"})
    assert r.status_code == 400
    r = client.post("/auth/change-password", headers=auth,
                    json={"current_password": PASSWORD, "new_password": "NewPassw0rd"})
    assert r.status_code == 200
    assert login(client, ADMIN_EMAIL, password="NewPassw0rd").status_code == 200


def test_weak_new_password_rejected(client, auth):
    r = client.post("/auth/change-password", headers=auth,
                    json={"current_password": PASSWORD, "new_password": "short"})
    assert r.status_code == 422


def test_forgot_and_reset_password(client, admin, monkeypatch):
    monkeypatch.setattr(settings, "dev_return_reset_token", True)
    r = client.post("/auth/forgot-password", json={"email": ADMIN_EMAIL})
    token = r.json()["reset_token"]
    assert token
    assert client.post("/auth/reset-password", json={"token": token, "new_password": "Reset1234"}).status_code == 200
    # token can be used only once
    assert client.post("/auth/reset-password", json={"token": token, "new_password": "Reset1234"}).status_code == 400
    assert login(client, ADMIN_EMAIL, password="Reset1234").status_code == 200


def test_forgot_password_generic_reply(client, admin, monkeypatch):
    monkeypatch.setattr(settings, "dev_return_reset_token", False)
    a = client.post("/auth/forgot-password", json={"email": ADMIN_EMAIL}).json()
    b = client.post("/auth/forgot-password", json={"email": "missing@test.com"}).json()
    assert a == b and a["reset_token"] is None
