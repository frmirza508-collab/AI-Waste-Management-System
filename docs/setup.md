# Setup and running

## Requirements
- Python 3.12 and [uv](https://docs.astral.sh/uv/)
- Node.js 20+ (LTS), for the admin dashboard
- Optional: PostgreSQL 16 (`docker compose up -d` in `backend/`). SQLite works for development.

## Backend (FastAPI)
```powershell
cd backend
uv venv --python 3.12 .venv
uv pip install --python .venv -r requirements.txt
copy .env.example .env          # then edit: SQLite line, SECRET_KEY, DEV_RETURN_RESET_TOKEN=true for dev
.venv\Scripts\python -m scripts.train_model    # synthetic dataset + Random Forest (about 30 s)
.venv\Scripts\python -m uvicorn app.main:app --reload
```
- API: http://localhost:8000. Swagger: http://localhost:8000/docs
- First admin comes from `.env` (`FIRST_ADMIN_EMAIL` / `FIRST_ADMIN_PASSWORD`, default `admin@example.com` / `Admin@12345`).
- There is **no seed or demo data**. The database starts with only the first admin. Add dustbins, vehicles and drivers from the dashboard, then create each driver's login in Drivers or Accounts.
- Fill levels only change through the simulator: `POST /fill-levels/simulate` (the "Simulate 1 hour" button) or the background loop (`SIMULATOR_AUTORUN=true` in `.env`, or the switch in Settings).
- If the model file is missing, it is trained automatically on the first suggestion request.

Tests (in-memory SQLite, about 15 s):
```powershell
cd backend
.venv\Scripts\python -m pytest -q
```

### Important .env settings
| Key | Meaning |
|---|---|
| DATABASE_URL | `sqlite:///./waste.db` or `postgresql+psycopg2://...` |
| FILL_THRESHOLD | Default collection threshold (admin can change it in Settings) |
| SIMULATOR_AUTORUN | Whether the background simulator starts switched on (toggle later in Settings) |
| SIMULATOR_INTERVAL_SECONDS / SIMULATOR_HOURS_PER_TICK | Default simulator speed |
| DEV_RETURN_RESET_TOKEN | `true` only in development: forgot-password returns the token |
| GOOGLE_MAPS_API_KEY | Optional. Uses road distances for routes; haversine when empty |
| DEPOT_LATITUDE / DEPOT_LONGITUDE | Start point for drivers without GPS |

## Admin dashboard (React + Vite)
```powershell
cd admin-dashboard
copy .env.example .env      # VITE_API_URL=http://localhost:8000
npm install
npm run dev                 # http://localhost:5173
npm run build               # production build into dist/
```
Log in with the admin account. Driver accounts are refused on the dashboard ("Access denied").
