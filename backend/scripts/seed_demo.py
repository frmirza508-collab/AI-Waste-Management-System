"""Fill the database with demo data (Lahore area). Run from the backend folder:
    .venv/Scripts/python -m scripts.seed_demo
Safe to run twice: existing records (same code/email/plate) are skipped."""
import random
from datetime import date

from sqlalchemy import select

from app.core.security import hash_password
from app.database import Base, SessionLocal, engine
from app.main import seed_first_admin
from app.models import Driver, Dustbin, Role, User, Vehicle
from app.services.simulator import record_reading

DEMO_PASSWORD = "Driver@123"

VEHICLES = [("LEA-1101", "Compactor Truck", 3000), ("LEA-1102", "Compactor Truck", 3000),
            ("LEB-2201", "Mini Truck", 1500), ("LEB-2202", "Mini Truck", 1500),
            ("LEC-3301", "Loader Rickshaw", 600), ("LEC-3302", "Tipper", 2500)]

DRIVERS = [("Ali Raza", "0300-1111111"), ("Bilal Ahmed", "0301-2222222"), ("Usman Tariq", "0302-3333333"),
           ("Hamza Iqbal", "0303-4444444"), ("Zain Abbas", "0304-5555555"), ("Fahad Mehmood", "0305-6666666")]

# (location, lat, lng)
BINS = [("Liberty Market, Gulberg", 31.5106, 74.3446), ("MM Alam Road", 31.5145, 74.3507),
        ("Model Town Park", 31.4834, 74.3264), ("Johar Town Block G", 31.4697, 74.2728),
        ("Emporium Mall", 31.4676, 74.2660), ("Anarkali Bazaar", 31.5662, 74.3110),
        ("Mall Road, GPO", 31.5672, 74.3143), ("Data Darbar", 31.5793, 74.3046),
        ("Badshahi Mosque Road", 31.5880, 74.3100), ("Garden Town", 31.5040, 74.3270),
        ("Faisal Town", 31.4800, 74.3060), ("DHA Phase 5", 31.4626, 74.4088),
        ("Packages Mall", 31.4713, 74.3550), ("Township Market", 31.4500, 74.3080),
        ("Iqbal Town, Moon Market", 31.5120, 74.2870), ("Shadman Market", 31.5370, 74.3300),
        ("Cantt, Fortress Stadium", 31.5300, 74.3700), ("Wapda Town", 31.4350, 74.2650),
        ("Bahria Town Gate", 31.3700, 74.1800), ("Allama Iqbal Airport Road", 31.5180, 74.4030)]


def main():
    Base.metadata.create_all(bind=engine)
    seed_first_admin()
    rng = random.Random(7)
    with SessionLocal() as db:
        vehicles = []
        for plate, vtype, cap in VEHICLES:
            v = db.scalar(select(Vehicle).where(Vehicle.plate_number == plate))
            if v is None:
                v = Vehicle(plate_number=plate, vehicle_type=vtype, capacity_kg=cap)
                db.add(v)
                db.flush()
            vehicles.append(v)

        for i, (name, phone) in enumerate(DRIVERS):
            email = f"{name.split()[0].lower()}@driver.com"
            if db.scalar(select(User).where(User.email == email)):
                continue
            user = User(name=name, email=email, phone=phone, password_hash=hash_password(DEMO_PASSWORD),
                        role=Role.driver)
            db.add(user)
            db.flush()
            lat, lng = BINS[i * 3][1:]  # start each driver near a different area
            d = Driver(name=name, phone=phone, license_no=f"LHR-{40000 + i}", joining_date=date(2025, 1 + i, 10),
                       vehicle_id=vehicles[i].id, user_id=user.id, completion_rate=round(rng.uniform(0.75, 0.98), 2),
                       last_latitude=lat + 0.004, last_longitude=lng - 0.004)
            db.add(d)
            db.flush()
            d.code = f"DRV-{d.id:03d}"

        for i, (loc, lat, lng) in enumerate(BINS):
            code = f"DB-{101 + i:04d}"
            if db.scalar(select(Dustbin).where(Dustbin.code == code)):
                continue
            b = Dustbin(code=code, location=loc, latitude=lat, longitude=lng,
                        capacity_litres=rng.choice([120, 240, 660, 1100]),
                        waste_type=rng.choice(["General waste", "Recyclable", "Organic"]),
                        accumulation_rate=round(rng.uniform(1.5, 6.0), 1))
            db.add(b)
            db.flush()
            record_reading(db, b, rng.uniform(10, 70))
        db.commit()
    print(f"Demo data ready. Driver accounts use password {DEMO_PASSWORD} (e.g. ali@driver.com)")


if __name__ == "__main__":
    main()
