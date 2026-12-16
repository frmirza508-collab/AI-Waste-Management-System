# Waste Management Backend (FYP) - instructions for Claude Code

Stack: FastAPI, SQLAlchemy 2.0, PostgreSQL (SQLite for tests), JWT auth, pytest.
Later: scikit-learn Random Forest (driver allocation), Google OR-Tools (routing), simulated fill levels (no IoT).

## Already written
app/core/config.py, app/core/security.py, app/database.py, app/models.py,
app/schemas.py, app/deps.py, app/services/simulator.py

## TODO (Sprint 1) - do in this order
1. app/routers/auth.py
   - POST /auth/login {email,password,interface:admin|driver}; check order: invalid credentials -> 401, suspended -> 403 "Account suspended", role/interface mismatch -> 403 "Access denied", else token.
   - POST /auth/logout (revoke jti), GET /auth/me, POST /auth/change-password, POST /auth/forgot-password (generic reply; return token only if settings.dev_return_reset_token), POST /auth/reset-password.
2. app/routers/users.py (admin only): POST /users/admins, POST /users/drivers (link driver profile), GET /users, PATCH /users/{id}/status (cannot suspend self), GET/PATCH /users/me.
3. app/routers/drivers.py, vehicles.py: CRUD, availability, search, driver code DRV-%03d.
4. app/routers/dustbins.py: CRUD, activate/deactivate, readings.
5. app/routers/fill_levels.py: GET /fill-levels/latest (needs_collection when fill >= FILL_THRESHOLD), POST /fill-levels/simulate, PUT /dustbins/{id}/fill-level.
6. app/main.py: lifespan with create_all, seed first admin from .env, optional simulator loop, CORS for localhost:5173 and 3000, include routers.
7. tests/ with in-memory SQLite (StaticPool) overriding get_db: login rules, dustbin CRUD, drivers, simulator.
8. No seed/demo data anywhere (seed_demo.py removed). Only the first admin is created, from .env.

## Later sprints
Collection tasks -> ScenarioGenerator + CSV dataset + Random Forest -> AllocationService -> OR-Tools routes -> emergencies/reassignment/notifications -> reports.
Note: synthetic ML results must be labelled as synthetic, not real-world validation.

## Progress
Layout: backend/ (FastAPI, run commands from here), admin-dashboard/ (React), driver-app/ (Flutter), docs/.
Tests: `cd backend; .venv/Scripts/python -m pytest -q`
- [x] Phase 1: auth, users, drivers, vehicles, dustbins, fill levels, main.py, tests
- [x] Sprint 1 clean-up (2026-12-16): seed_demo.py deleted, no fake data; new dustbins start at 0% and change only via the simulator; /fill-levels/latest returns accumulation_rate, is_simulated, threshold; 89 tests pass. Old local DB kept as backend/waste-demo-backup.db (gitignored)
- [x] Phase 2: CollectionTask + Alert models, auto task/alert at threshold (no duplicates), /tasks, /notifications
- [x] Phase 3: ScenarioGenerator (12 types x 500 cases = 36k rows), DataPreprocessor, ModelTrainer (RF), DriverAllocationModel, AllocationService, /allocation (synthetic data only, see docs/ml_report.md)
- [x] Phase 4: OR-Tools route per driver (haversine; Google key optional), /routes
- [x] Phase 5: Emergency + TaskReassignment, /emergencies (report, suggestions, reassign, resolve), /reassignments
- [x] Phase 6: SystemSetting (threshold, simulator on/off + speed, depot) at /settings; /reports (summary, collection-history, driver-performance, emergency-stats, fill-distribution)
- [x] Phase 7: admin-dashboard/ (login + 11 pages). Builds with `npm run build`; checked in the browser against the real backend (login rules, dashboard, ML assign, route map, emergency reassign, forms, mobile layout). Node is installed at D:/Development/Apps (not on the bash PATH by default).
- [x] Sprint 1 dashboard redesign (2026-12-16): design tokens in src/index.css (brand = emerald 700 on slate, Fira Sans/Fira Code), shared primitives in src/components/ui.tsx (EmptyState, Loading skeleton, ErrorBox with retry, SimulatedTag, Toolbar, Segmented), lucide icons (no emoji), grouped sidebar, new Profile page, login with inline forgot/reset, dashboard setup checklist instead of empty charts, manual fill override and starting fill removed from the UI. `npm run build` passes.
- [x] Sprint 1 driver app (2026-12-16): lib/theme.dart (same palette), login with suspended/access-denied messages and in-app server URL (default http://10.0.2.2:8000), forgot/reset password screen, change password screen, Home tab = profile + on-duty switch + logout. `flutter analyze` clean, `flutter test` 6 passed.
- [x] UI refresh (2026-12-16): navy #0a1530 + blue 700 + sunshine yellow theme (no green). Street illustration (admin CityScene.tsx, app fx.dart CityScene) that loops on login and shows real fill levels on the dashboard; 3D bin view (Bins3D.tsx, CSS 3D, drag to rotate); tilt cards, parallax, count-up; driver app Tilt3D hero, big duty switch, staggered Reveal. Place search on every admin map and the driver route map (Google Places with a key, Nominatim without). Driver in-app Google map when built with MAPS_API_KEY, OpenStreetMap otherwise.
- [x] Sensor devices (2026-12-16): a bin with a fill sensor + GPS module registers itself (POST /sensors/register or a reading with device_id + lat/lng) as BIN-%03d, Dustbin.device_id; position follows GPS (>20 m); simulator skips device bins; dashboard shows "Sensor". docs/device.md has the ESP32 sketch. 91 tests pass.
- [x] GitHub (2026-12-16): public repo https://github.com/frmirza508-collab/AI-Waste-Management-System (origin/main). Commits are authored by area owner: Fazal Raheem backend/deploy, Minahil ML/routing/emergencies/docs, Eman Idrees admin dashboard, Nofal driver app/iOS. Public repo: never commit .env, databases or keys. The free iPhone build runs on GitHub Actions on every push that changes driver-app/.
- [x] Public link from this PC (2026-12-16): Render needs a card, so `scripts/go_public.py` serves dashboard (/), API (/api) and driver web app (/driver/) from `vite preview` over a free serveo tunnel (localhost.run fallback; Cloudflare quick tunnels did not resolve), and pushes the link to server.json. The driver app reads server.json from GitHub on start and after a failed request, so it connects from any network. backend/.env has a fresh SECRET_KEY and admin password. Build the web app outside OneDrive (D:/Development/Apps/tmp/driver-app-build), or asset files go missing.
- [x] Fixed driver web link (2026-12-17): gh-pages branch = Flutter web build (base-href /AI-Waste-Management-System/), served at https://frmirza508-collab.github.io/AI-Waste-Management-System/ ; on github.io the app reads server.json, and vite preview allows that origin (CORS). iPhone build 5 (with auto-connect) is in Releases; Sideloadly is not installed on this PC.
- [x] Fixed dashboard link (2026-12-17): `npm run build:pages` (base /AI-Waste-Management-System/admin/, out dist-pages) goes to gh-pages admin/ + 404.html; on github.io src/api/client.ts reads server.json and retries once with a fresh lookup when the server is unreachable.
- Jira user stories (2026-12-17): docs/user_stories.md + docs/jira/user_stories.csv (11 epics, 38 stories, owner per story in labels). Not imported yet: the Atlassian connector needs sign-in, so import the CSV in Jira or sign in and create them from here.
- Docs: README.md, docs/setup.md, docs/api.md (generated from OpenAPI), docs/er_summary.md, docs/ml_report.md
