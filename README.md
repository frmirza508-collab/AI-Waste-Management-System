# AI-Based Zero Touched Management System for Waste Management

Final year project: FastAPI backend, React admin dashboard and a Flutter driver app (Android and iPhone).

**No demo data.** The database starts with only the first admin (from `backend/.env`). Everything else is entered through the apps. Dustbin fill levels are **simulated** from each dustbin's accumulation rate and are labelled "Simulated" in the UI.

| Part | Tech |
|---|---|
| Backend | FastAPI, SQLAlchemy 2, PostgreSQL / SQLite, JWT (PyJWT + bcrypt), pytest |
| Driver allocation (ML) | scikit-learn Random Forest, pandas, NumPy, Joblib. Trained on **synthetic data only** |
| Route optimisation | Google OR-Tools (an optimisation solver, not ML). Haversine distances, Google Maps optional |
| Dashboard | React 19, Vite, TypeScript, Tailwind CSS 4, React Router, TanStack Query, Axios, lucide icons, Recharts, Leaflet (OpenStreetMap) |
| Driver app | Flutter (Android Studio / emulator), http, shared_preferences |

## Team
| Member | Part of the project |
|---|---|
| Fazal Raheem | Backend: login and roles, drivers, vehicles, dustbins, fill levels, collection tasks, sensor devices, deployment |
| Minahil | AI and planning: synthetic dataset, Random Forest driver allocation, fill forecast, OR-Tools routes, emergencies, reports, documentation |
| Eman Idrees | Admin dashboard: design system, maps, 3D bin view, night mode, all admin screens |
| Nofal | Driver app: Flutter app, live map home, tasks and routes, emergencies, app icon, Android and iPhone builds |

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
driver-app/       Flutter driver app (open this folder in Android Studio)
docs/             setup, API list, ER summary, ML report
```

## Quick start
Full details in [docs/setup.md](docs/setup.md).

**1. Backend** (Python 3.12, uv). API at http://localhost:8000, Swagger at `/docs`.
```powershell
cd backend
uv venv --python 3.12 .venv; uv pip install --python .venv -r requirements.txt
copy .env.example .env          # set FIRST_ADMIN_EMAIL / FIRST_ADMIN_PASSWORD, SECRET_KEY
.venv\Scripts\python -m uvicorn app.main:app
.venv\Scripts\python -m pytest -q   # tests
```
Background simulator: `SIMULATOR_AUTORUN=true` in `.env` (or the switch in Settings). Manual: "Simulate 1 hour" in Dustbins, or `POST /fill-levels/simulate`.

**2. Admin dashboard** (Node 20+). http://localhost:5173, sign in with the first admin.
```powershell
cd admin-dashboard
copy .env.example .env          # VITE_API_URL=http://localhost:8000
npm install; npm run dev        # npm run build for production
```

**3. Driver app** (Flutter). Open `driver-app/` in Android Studio, start an emulator, press Run.
The default API URL is `http://10.0.2.2:8000` (the PC from the emulator); change it with the server icon on the login screen.
```powershell
cd driver-app
flutter pub get; flutter run     # flutter test, flutter analyze
```
Driver logins are created by the admin: Drivers > Add driver > Create login.

## Driver app install file (APK)
```powershell
cd driver-app
flutter build apk --release
# output: driver-app\build\app\outputs\flutter-apk\app-release.apk
```
On a real phone, open the server icon on the login screen and enter the backend URL
(the deployed API, or `http://<PC-Wi-Fi-IP>:8000` with uvicorn started using `--host 0.0.0.0`).

**iPhone:** GitHub builds it on every driver-app change. Download `ZeroTouch-Driver-iPhone.ipa` from
[Releases](https://github.com/frmirza508-collab/AI-Waste-Management-System/releases/latest) and install it with
Sideloadly and a free Apple ID ([docs/ios.md](docs/ios.md)).

## Google Maps (optional, needs your own key)
Everything works without a key: maps use OpenStreetMap and the place search uses OpenStreetMap search.
With a Google key (Google Cloud > APIs: Maps JavaScript API, Maps SDK for Android, Places API (New)):

| Where | Put the key | What it turns on |
|---|---|---|
| Admin dashboard | `VITE_GOOGLE_MAPS_API_KEY=...` in `admin-dashboard/.env` | Google map tiles and Google Places autocomplete in every map search box |
| Driver app | `MAPS_API_KEY=...` in `driver-app/android/local.properties`, and build with `--dart-define=MAPS_API_KEY=...` | In-app Google map on the Route tab and Google place search |
| Backend | `GOOGLE_MAPS_API_KEY=...` in `backend/.env` | Real road distances and the road-following route line |

The "Start navigation in Google Maps" buttons in the driver app never need a key.
Keys stay out of git (`.env` and `local.properties` are ignored). Restrict each key to its app in Google Cloud.

## Deploy (Render)
`render.yaml` creates the API, a free PostgreSQL database and the dashboard as a static site:

| | URL |
|---|---|
| Admin dashboard | https://ztwm-fyp-admin.onrender.com |
| API (driver app default in release builds) | https://ztwm-fyp-api.onrender.com |

1. dashboard.render.com: sign up with GitHub.
2. *New* > *Blueprint* > choose this repository > *Connect*.
3. Enter the first admin: `FIRST_ADMIN_EMAIL` and a strong `FIRST_ADMIN_PASSWORD` (not the one in `.env.example`,
   which is public). Click *Deploy Blueprint*. The first deploy takes about 10 minutes.
4. If Render had to add a suffix to a service name, set the dashboard's `VITE_API_URL` to the API's real URL and
   redeploy the dashboard; in the driver app, enter the API URL under the server button.

The backend runs on PostgreSQL there (tested with the full test suite on PostgreSQL). Render's free database
expires after 30 days unless it is upgraded.

Free Render services sleep when idle, so the first request after a pause takes about a minute.

## Public link from this PC (no card, no account)
Render needs a card, so the PC itself can be the server. One link serves the admin dashboard (`/`), the API
(`/api`) and the driver web app (`/driver/`), from any Wi-Fi or mobile data, while the PC is on:
```powershell
cd admin-dashboard; $env:VITE_API_URL="/api"; npm run build; cd ..
cd driver-app; flutter build web --release --base-href=/driver/; cd ..
Copy-Item -Recurse -Force driver-app\build\web admin-dashboard\dist\driver
backend\.venv\Scripts\python scripts\go_public.py
```
`go_public.py` opens a free [serveo](https://serveo.net) tunnel (or [localhost.run](https://localhost.run) when serveo is down) and writes the link to `server.json`
on GitHub. The driver app (Android, iPhone) reads that file when it starts, so phones connect by themselves;
the link changes now and then and the app follows it. Before sharing the link, make sure `backend/.env` has its
own `SECRET_KEY`, `DEV_RETURN_RESET_TOKEN=false` and an admin password that is not the public example.

The admin dashboard and the driver web app also have fixed addresses on GitHub Pages (branch `gh-pages`).
Dashboard: https://frmirza508-collab.github.io/AI-Waste-Management-System/admin/ (build with `npm run build:pages`,
copy `dist-pages` to `admin/` and its index.html to `404.html`). Both find the server from `server.json`.
The driver web app: https://frmirza508-collab.github.io/AI-Waste-Management-System/ . On an iPhone open it in
Safari and use Share > Add to Home Screen; it keeps working when the tunnel link changes. To update it, build with
`flutter build web --release --base-href=/AI-Waste-Management-System/` and push `build/web` (plus `.nojekyll`) to `gh-pages`.

## Docs
- [Setup and running](docs/setup.md)
- [API endpoints](docs/api.md) (72 endpoints, also at `/docs` when the server runs)
- [ER summary](docs/er_summary.md)
- [ML report](docs/ml_report.md)
- [Smart-bin device: auto-registration with GPS, ESP32 sketch](docs/device.md)
- [Driver app on iPhone (free Sideloadly or TestFlight) and Android (APK)](docs/ios.md)
