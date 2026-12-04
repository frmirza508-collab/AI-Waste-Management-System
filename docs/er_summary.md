# ER summary

All tables are created by SQLAlchemy (`Base.metadata.create_all`) on startup. Models: `backend/app/models.py`.

| Table | Purpose | Key columns / relations |
|---|---|---|
| users | Login accounts (admin or driver) | email (unique), password_hash (bcrypt), role, status (active/suspended) |
| drivers | Driver profiles | code DRV-001, availability, completion_rate, current_workload, last lat/lng, vehicle_id -> vehicles, user_id -> users (1:1) |
| vehicles | Collection vehicles | plate_number (unique), vehicle_type, capacity_kg, status |
| dustbins | Bins with GPS and a simulated fill level | code (unique), lat/lng, capacity_litres, fill_percentage, accumulation_rate (%/hour), status |
| fill_level_readings | History of fill levels | dustbin_id -> dustbins, fill_percentage, is_simulated (false = manual override) |
| collection_tasks | Job to empty one dustbin | dustbin_id, driver_id (nullable), status, priority, fill_at_creation, timestamps |
| alerts | Admin notifications | type (threshold/emergency/reassignment/system), severity, links to dustbin/task/driver/emergency, is_read |
| emergencies | Driver emergency reports | driver_id, type (vehicle_breakdown/heavy_traffic/road_blockage/other), status (reported/resolved), lat/lng |
| task_reassignments | History of a task changing driver | task_id, from_driver_id, to_driver_id, emergency_id (nullable), reason, confirmed_by -> users |
| routes | OR-Tools result per driver | driver_id, total_distance_km, distance_source (haversine/google), start point |
| route_stops | Ordered stops of a route | route_id, sequence, task_id, dustbin_id, lat/lng, distance_from_prev_km |
| system_settings | One row of admin-editable settings | fill_threshold, simulator_enabled, simulator_hours_per_tick, simulator_interval_seconds, depot lat/lng |
| revoked_tokens | Logged-out JWTs | jti |
| password_reset_tokens | Forgot-password tokens | user_id, token_hash (sha256), expires_at, used |

Relationships in short:
- users 1 to 0..1 drivers. A driver account is linked to a driver profile.
- vehicles 1 to 0..1 drivers. A vehicle can belong to only one driver.
- dustbins 1 to many fill_level_readings, and 1 to many collection_tasks. At most one task per dustbin is open at a time.
- drivers 1 to many collection_tasks, emergencies and routes.
- emergencies 1 to many task_reassignments.
- routes 1 to many route_stops.
