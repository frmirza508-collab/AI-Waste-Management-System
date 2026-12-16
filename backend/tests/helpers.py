"""Small helpers to create data through the API in tests."""
from tests.conftest import PASSWORD, login


def new_bin(client, auth, code="DB-0101", fill=0, lat=31.50, lng=74.33, rate=5):
    body = {"code": code, "location": f"Street {code}", "latitude": lat, "longitude": lng,
            "accumulation_rate": rate}
    b = client.post("/dustbins", json=body, headers=auth).json()
    if fill:  # new bins start empty; tests jump to a level with the manual override
        b = client.put(f"/dustbins/{b['id']}/fill-level", json={"fill_percentage": fill}, headers=auth).json()
    return b


def new_driver(client, auth, name="Ali Raza", lat=31.51, lng=74.34, **extra):
    return client.post("/drivers", json={"name": name, "last_latitude": lat, "last_longitude": lng, **extra},
                       headers=auth).json()


def fill(client, auth, bin_id, value):
    return client.put(f"/dustbins/{bin_id}/fill-level", json={"fill_percentage": value}, headers=auth)


def driver_headers(client, auth, driver_id, email="drv@test.com"):
    client.post("/users/drivers", json={"driver_id": driver_id, "email": email, "password": PASSWORD}, headers=auth)
    token = login(client, email, interface="driver").json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
