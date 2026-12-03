from app.models import Role
from tests.conftest import DRIVER_EMAIL, PASSWORD, login, make_user


def test_create_admin_and_duplicate(client, auth):
    body = {"name": "Second Admin", "email": "two@test.com", "password": PASSWORD}
    assert client.post("/users/admins", json=body, headers=auth).status_code == 201
    assert client.post("/users/admins", json=body, headers=auth).status_code == 409


def test_create_driver_account_linked(client, auth):
    d = client.post("/drivers", json={"name": "Ali Khan"}, headers=auth).json()
    r = client.post("/users/drivers", json={"driver_id": d["id"], "email": DRIVER_EMAIL, "password": PASSWORD},
                    headers=auth)
    assert r.status_code == 201 and r.json()["role"] == "driver"
    assert client.get(f"/drivers/{d['id']}", headers=auth).json()["user_id"] == r.json()["id"]
    # second account for the same driver is refused
    r2 = client.post("/users/drivers", json={"driver_id": d["id"], "email": "x@test.com", "password": PASSWORD},
                     headers=auth)
    assert r2.status_code == 409
    assert login(client, DRIVER_EMAIL, interface="driver").status_code == 200


def test_list_and_filter_users(client, auth, db):
    make_user(db, DRIVER_EMAIL, Role.driver)
    assert len(client.get("/users", headers=auth).json()) == 2
    assert len(client.get("/users?role=driver", headers=auth).json()) == 1


def test_suspend_and_reactivate(client, auth, db):
    u = make_user(db, DRIVER_EMAIL, Role.driver)
    r = client.patch(f"/users/{u.id}/status", json={"status": "suspended"}, headers=auth)
    assert r.json()["status"] == "suspended"
    assert login(client, DRIVER_EMAIL, interface="driver").status_code == 403
    client.patch(f"/users/{u.id}/status", json={"status": "active"}, headers=auth)
    assert login(client, DRIVER_EMAIL, interface="driver").status_code == 200


def test_cannot_suspend_self(client, auth, admin):
    r = client.patch(f"/users/{admin.id}/status", json={"status": "suspended"}, headers=auth)
    assert r.status_code == 400


def test_admin_reset_user_password(client, auth, db):
    u = make_user(db, DRIVER_EMAIL, Role.driver)
    assert client.post(f"/users/{u.id}/reset-password", json={"new_password": "Fresh1234"},
                       headers=auth).status_code == 200
    assert login(client, DRIVER_EMAIL, interface="driver", password="Fresh1234").status_code == 200


def test_profile_get_update(client, auth):
    r = client.patch("/users/me", json={"name": "Renamed Admin", "phone": "0300"}, headers=auth)
    assert r.json()["name"] == "Renamed Admin"
    assert client.get("/users/me", headers=auth).json()["phone"] == "0300"


def test_driver_cannot_use_admin_endpoints(client, db):
    make_user(db, DRIVER_EMAIL, Role.driver)
    token = login(client, DRIVER_EMAIL, interface="driver").json()["access_token"]
    assert client.get("/users", headers={"Authorization": f"Bearer {token}"}).status_code == 403
