# API endpoints

Base URL: `http://localhost:8000`. Interactive docs: `http://localhost:8000/docs` (Swagger UI).

All endpoints except `/`, `/auth/login`, `/auth/forgot-password` and `/auth/reset-password` need `Authorization: Bearer <token>`. Most are admin only. The driver app (built later) uses `/tasks/my`, `/tasks/{id}/start`, `/tasks/{id}/complete`, `/routes/my`, `POST /emergencies` and `/emergencies/my`.


## Health

| Method | Path | Description |
|---|---|---|
| GET | `/` | Health |

## Auth

| Method | Path | Description |
|---|---|---|
| POST | `/auth/login` | Login |
| POST | `/auth/logout` | Logout |
| GET | `/auth/me` | Me |
| POST | `/auth/change-password` | Change Password |
| POST | `/auth/forgot-password` | Forgot Password |
| POST | `/auth/reset-password` | Reset Password |

## Users

| Method | Path | Description |
|---|---|---|
| GET | `/users/me` | Get Profile |
| PATCH | `/users/me` | Update Profile |
| POST | `/users/admins` | Create Admin |
| POST | `/users/drivers` | Create Driver Account |
| GET | `/users` | List Users |
| GET | `/users/{user_id}` | Get User |
| PATCH | `/users/{user_id}/status` | Set Status |
| POST | `/users/{user_id}/reset-password` | Admin Reset Password |

## Drivers

| Method | Path | Description |
|---|---|---|
| POST | `/drivers` | Create Driver |
| GET | `/drivers` | List Drivers |
| GET | `/drivers/{driver_id}` | Get Driver |
| PATCH | `/drivers/{driver_id}` | Update Driver |
| DELETE | `/drivers/{driver_id}` | Delete Driver |
| PATCH | `/drivers/{driver_id}/availability` | Set Availability |

## Vehicles

| Method | Path | Description |
|---|---|---|
| POST | `/vehicles` | Create Vehicle |
| GET | `/vehicles` | List Vehicles |
| GET | `/vehicles/{vehicle_id}` | Get Vehicle |
| PATCH | `/vehicles/{vehicle_id}` | Update Vehicle |
| DELETE | `/vehicles/{vehicle_id}` | Delete Vehicle |

## Dustbins

| Method | Path | Description |
|---|---|---|
| POST | `/dustbins` | Create Dustbin |
| GET | `/dustbins` | List Dustbins |
| GET | `/dustbins/{dustbin_id}` | Get Dustbin |
| PATCH | `/dustbins/{dustbin_id}` | Update Dustbin |
| DELETE | `/dustbins/{dustbin_id}` | Delete Dustbin |
| POST | `/dustbins/{dustbin_id}/activate` | Activate |
| POST | `/dustbins/{dustbin_id}/deactivate` | Deactivate |
| GET | `/dustbins/{dustbin_id}/readings` | Readings |

## Fill levels

| Method | Path | Description |
|---|---|---|
| GET | `/fill-levels/latest` | Latest |
| POST | `/fill-levels/simulate` | Simulate |
| PUT | `/dustbins/{dustbin_id}/fill-level` | Manual override by the admin (stored as a non-simulated reading). |

## Collection tasks

| Method | Path | Description |
|---|---|---|
| GET | `/tasks` | List Tasks |
| POST | `/tasks` | Create Task |
| POST | `/tasks/check-thresholds` | Run the threshold check now (it also runs after every simulator tick). |
| GET | `/tasks/my` | My Tasks |
| GET | `/tasks/{task_id}` | Get Task |
| POST | `/tasks/{task_id}/assign` | Admin confirms the driver for a task (usually picked from the ML suggestions). |
| POST | `/tasks/{task_id}/cancel` | Cancel |
| POST | `/tasks/{task_id}/start` | Start |
| POST | `/tasks/{task_id}/complete` | Complete |

## Notifications

| Method | Path | Description |
|---|---|---|
| GET | `/notifications` | List Alerts |
| GET | `/notifications/unread-count` | Unread Count |
| POST | `/notifications/{alert_id}/read` | Mark Read |
| POST | `/notifications/read-all` | Mark All Read |

## ML allocation

| Method | Path | Description |
|---|---|---|
| GET | `/allocation/tasks/{task_id}/suggestions` | Ranked drivers for a task. Confirm one with POST /tasks/{id}/assign. |
| GET | `/allocation/model` | Model Info |
| POST | `/allocation/model/retrain` | Regenerate the synthetic dataset and retrain (takes a few seconds). |

## Routes (OR-Tools)

| Method | Path | Description |
|---|---|---|
| GET | `/routes` | Latest route of every driver (for the routes map). |
| POST | `/routes/drivers/{driver_id}/generate` | Generate |
| GET | `/routes/drivers/{driver_id}` | Get Driver Route |
| GET | `/routes/my` | Driver app: latest route of the logged-in driver. |

## Emergencies

| Method | Path | Description |
|---|---|---|
| POST | `/emergencies` | Drivers report for themselves; an admin must give driver_id. |
| GET | `/emergencies` | List Emergencies |
| GET | `/emergencies/my` | My Emergencies |
| GET | `/emergencies/{emergency_id}` | Get Emergency |
| GET | `/emergencies/{emergency_id}/suggestions` | ML-ranked replacement drivers for every open task of the reporting driver. |
| POST | `/emergencies/{emergency_id}/reassign` | Admin confirms the replacement driver; tasks move and TaskReassignment rows are stored. |
| POST | `/emergencies/{emergency_id}/resolve` | Resolve |
| GET | `/reassignments` | List Reassignments |

## Reports

| Method | Path | Description |
|---|---|---|
| GET | `/reports/summary` | Summary |
| GET | `/reports/collection-history` | Collection History |
| GET | `/reports/driver-performance` | Driver Performance |
| GET | `/reports/emergency-stats` | Emergency Stats |
| GET | `/reports/fill-distribution` | Fill Distribution |

## System settings

| Method | Path | Description |
|---|---|---|
| GET | `/settings` | Read Settings |
| PUT | `/settings` | Update Settings |
