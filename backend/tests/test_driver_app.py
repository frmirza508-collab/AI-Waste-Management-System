"""Endpoints used by the Flutter driver app."""
from tests.helpers import driver_headers, new_driver


def test_driver_profile_location_and_availability(client, auth):
    d = new_driver(client, auth)
    h = driver_headers(client, auth, d["id"])
    assert client.get("/drivers/me", headers=h).json()["id"] == d["id"]

    r = client.put("/drivers/me/location", json={"latitude": 31.55, "longitude": 74.36}, headers=h)
    assert r.status_code == 200 and r.json()["last_latitude"] == 31.55

    assert client.patch("/drivers/me/availability", json={"availability": "unavailable"},
                        headers=h).json()["availability"] == "unavailable"
    assert client.patch("/drivers/me/availability", json={"availability": "busy"}, headers=h).status_code == 400


def test_driver_cannot_go_available_with_open_emergency(client, auth):
    d = new_driver(client, auth)
    h = driver_headers(client, auth, d["id"])
    client.post("/emergencies", json={"type": "heavy_traffic"}, headers=h)
    r = client.patch("/drivers/me/availability", json={"availability": "available"}, headers=h)
    assert r.status_code == 400


def test_admin_is_not_a_driver(client, auth):
    assert client.get("/drivers/me", headers=auth).status_code == 403
    assert client.get("/drivers/1", headers=auth).status_code == 404  # /drivers/{id} still works for admins
