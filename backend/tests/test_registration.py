"""Driver self-registration from the app: pending until the admin approves."""
from tests.conftest import login

NEW = {"name": "Kamran Ali", "email": "kamran@driver.com", "password": "Driver@123", "phone": "0300-1112223",
       "license_no": "LHR-998877"}


def test_register_wait_for_approval_then_login(client, auth):
    r = client.post("/auth/register-driver", json=NEW)
    assert r.status_code == 201
    assert login(client, NEW["email"], interface="driver", password=NEW["password"]).json()["detail"] == \
        "Account waiting for admin approval"

    users = client.get("/users?status=pending", headers=auth).json()
    assert [u["email"] for u in users] == [NEW["email"]]
    alerts = client.get("/notifications", headers=auth).json()
    assert alerts[0]["type"] == "registration"
    driver = client.get("/drivers?search=Kamran", headers=auth).json()[0]
    assert driver["code"].startswith("DRV-") and driver["availability"] == "unavailable"
    assert driver["license_no"] == "LHR-998877"

    client.patch(f"/users/{users[0]['id']}/status", json={"status": "active"}, headers=auth)  # admin approves
    r = login(client, NEW["email"], interface="driver", password=NEW["password"])
    assert r.status_code == 200 and r.json()["role"] == "driver"
    assert client.get("/drivers?search=Kamran", headers=auth).json()[0]["availability"] == "available"


def test_register_rejects_duplicate_and_weak_password(client, auth):
    assert client.post("/auth/register-driver", json=NEW).status_code == 201
    assert client.post("/auth/register-driver", json=NEW).status_code == 409
    assert client.post("/auth/register-driver", json={**NEW, "email": "x@driver.com", "password": "short"}).status_code == 422


def test_wrong_password_still_401_for_pending(client, auth):
    client.post("/auth/register-driver", json=NEW)
    assert login(client, NEW["email"], interface="driver", password="Wrong@1234").status_code == 401
