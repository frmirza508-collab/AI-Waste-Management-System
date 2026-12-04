# Zero Touch Driver (Flutter)

Driver app for the AI-Based Zero Touched Waste Management System. It talks to the same FastAPI backend as the admin dashboard.
Only accounts with the **driver** role can log in. Admin accounts get "Access denied".

## Screens
| Tab | What it does | Backend endpoints |
|---|---|---|
| Tasks | Shows tasks assigned to me. Start, Complete (resets the bin to 0%) and Navigate (Google Maps) | `GET /tasks/my`, `POST /tasks/{id}/start`, `POST /tasks/{id}/complete` |
| Route | Shows the OR-Tools route on an OpenStreetMap map, with stop order and distances. "Start navigation in Google Maps" opens all stops | `GET /routes/my` |
| Emergency | Report a vehicle breakdown, heavy traffic, road blockage or other problem (GPS optional). Shows my past reports | `POST /emergencies`, `GET /emergencies/my` |
| Profile | On duty / off duty, share GPS location (the next route starts there), vehicle, completion rate, change password, logout | `GET /drivers/me`, `PATCH /drivers/me/availability`, `PUT /drivers/me/location`, `POST /auth/change-password` |

Google Maps navigation links need no API key. The road shape on the route map comes from the backend. It only appears when `GOOGLE_MAPS_API_KEY` is set there; without it the app draws straight lines.

## Run
Start the backend first (see `docs/setup.md`). Then run these from this folder:

```powershell
flutter pub get
# in the browser (port 3000 is already allowed by the backend CORS settings)
flutter run -d chrome --web-port 3000
# Android emulator: the app uses http://10.0.2.2:8000 (your PC) by default
flutter run
# real phone on the same Wi-Fi: start uvicorn with --host 0.0.0.0, then
flutter run --dart-define=API_URL=http://<your-PC-IP>:8000
```

Build an APK to install on a phone:

```powershell
flutter build apk --release --dart-define=API_URL=http://<your-PC-IP>:8000
# output: build/app/outputs/flutter-apk/app-release.apk
```

Demo driver logins come from `backend/scripts/seed_demo.py`, for example `fahad@driver.com` with password `Driver@123`.

## Tests
```powershell
flutter analyze
flutter test
```
