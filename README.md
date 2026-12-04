# AI-Based Zero Touched Management System for Waste Management

Final year project. Admin side: FastAPI backend and React admin dashboard. The Flutter driver app comes later.

| Part | Tech |
|---|---|
| Backend | FastAPI, SQLAlchemy 2, PostgreSQL / SQLite, JWT (PyJWT + bcrypt), pytest |
| Driver allocation (ML) | scikit-learn Random Forest, pandas, NumPy, Joblib. Trained on **synthetic data only** |
| Route optimisation | Google OR-Tools (an optimisation solver, not ML). Haversine distances, Google Maps optional |
| Dashboard | React 19, Vite, TypeScript, Tailwind CSS, React Router, TanStack Query, Axios, Recharts, Leaflet (OpenStreetMap) |

## How it works
1. Dustbin fill levels are **simulated**. There is no IoT or camera. Each bin grows by its accumulation rate (% per hour). The simulator runs in the background (switch it on in Settings) or by the "Simulate 1 hour" button.
2. When a bin reaches the threshold (default 80%), an **alert** and one **pending collection task** are created. A bin never gets a duplicate open task.
3. The admin opens the task. The **Random Forest** ranks the available drivers using distance, workload, vehicle capacity, completion rate, traffic and emergency status. The admin **confirms** one driver.
4. **OR-Tools** computes the shortest visiting order of each driver's assigned bins.
5. A driver can report an **emergency** (vehicle breakdown, heavy traffic, road blockage, other). The report is stored and the driver's availability changes. The admin is notified, and the ML model suggests replacement drivers. When the admin confirms, the tasks move and a TaskReassignment record is kept.
6. Reports cover KPIs, collection history, driver performance, emergency statistics and model metrics.

> **ML disclaimer.** The allocation model is trained and evaluated on data made by `ScenarioGenerator`
> (12 scenario types × 500 cases = 36,000 rows). Its accuracy (~92%) shows that the pipeline works.
> It is **not** a real-world validation. See [docs/ml_report.md](docs/ml_report.md).

## Folders
```
backend/          FastAPI app (app/), ML code (app/ml), scripts/, tests/, ml/data + ml/artifacts
admin-dashboard/  React admin dashboard
docs/             setup, API list, ER summary, ML report
```

## Quick start
See [docs/setup.md](docs/setup.md). In short:
```powershell
cd backend; .venv\Scripts\python -m scripts.seed_demo; .venv\Scripts\python -m uvicorn app.main:app --reload
cd admin-dashboard; npm install; npm run dev
```

## Docs
- [Setup and running](docs/setup.md)
- [API endpoints](docs/api.md) (72 endpoints, also at `/docs` when the server runs)
- [ER summary](docs/er_summary.md)
- [ML report](docs/ml_report.md)
