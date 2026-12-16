# Zero Touch Driver (Flutter)

Driver app for the AI-Based Zero Touched Waste Management System. It talks to the same FastAPI backend as the admin dashboard.
Only accounts with the **driver** role can log in. Admin accounts get "Access denied".

## Screens
Sign-in screens (Sprint 1): **Login** (`POST /auth/login` with `interface: "driver"`; shows clear messages for
"Account suspended" and "Access denied"), **Forgot / reset password** (`/auth/forgot-password`, `/auth/reset-password`;
in development the backend returns the token and the app fills it in), **Server settings** (the dns icon on the login screen).

| Tab | What it does | Backend endpoints |
|---|---|---|
| Home (Sprint 1) | My profile, on duty / off duty switch, share GPS location, vehicle, change password, logout | `GET /drivers/me`, `GET /auth/me`, `PATCH /drivers/me/availability`, `PUT /drivers/me/location`, `POST /auth/change-password`, `POST /auth/logout` |
| Tasks | Shows tasks assigned to me. Start, Complete (resets the bin to 0%) and Navigate (Google Maps) | `GET /tasks/my`, `POST /tasks/{id}/start`, `POST /tasks/{id}/complete` |
| Route | Shows the OR-Tools route on an OpenStreetMap map, with stop order and distances. "Start navigation in Google Maps" opens all stops | `GET /routes/my` |
| Emergency | Report a vehicle breakdown, heavy traffic, road blockage or other problem (GPS optional). Shows my past reports | `POST /emergencies`, `GET /emergencies/my` |

Google Maps navigation links need no API key. The road shape on the route map comes from the backend. It only appears when `GOOGLE_MAPS_API_KEY` is set there; without it the app draws straight lines.

## Run in Android Studio
1. Start the backend first (see `docs/setup.md`).
2. Android Studio > Open > select this `driver-app` folder. Let it run `flutter pub get`.
3. Start an emulator (Device Manager) and press Run (`main.dart`).
4. The app calls `http://10.0.2.2:8000` by default, which is your PC as seen from the emulator.
   Change it any time with the server icon on the login screen (saved on the device).

## Run from the command line
Run these from this folder:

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

There are no demo logins. Create a driver in the admin dashboard (Drivers > Add driver), then "Create login" on that row, and sign in here with that email and password.

## Tests
```powershell
flutter analyze
flutter test
```
