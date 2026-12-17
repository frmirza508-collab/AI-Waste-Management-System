# Viva notes: likely questions and short answers

AI-Based Zero Touched Management System for Waste Management. Use these as talking points, in your own words.

## The project

**What is it?**
A waste collection system that needs almost no manual work. Dustbins report how full they are, the system
creates a collection task by itself when a bin crosses the threshold (80% by default), an AI model ranks the
drivers for that task, and Google OR-Tools plans the shortest route. If a driver has a breakdown, the system
suggests a replacement driver and moves the tasks.

**What problem does it solve?**
- Fixed schedules: busy bins overflow before the truck comes back.
- Wasted trips: half-empty bins are visited anyway (fuel, time, driver hours).
- Manual dispatch: someone assigns drivers by hand, and a breakdown leaves tasks waiting.

**Who uses it?**
- Admin (municipality or company supervisor): web dashboard.
- Drivers: mobile app on Android or iPhone, or the web app.

## Technology

| Part | Technology | Owner |
|---|---|---|
| Backend API | Python, FastAPI, SQLAlchemy 2.0, JWT sign-in, bcrypt | Fazal Raheem |
| Database | PostgreSQL (SQLite for tests and local runs) | Fazal Raheem |
| AI / ML | scikit-learn Random Forest (driver allocation, fill forecast) | Minahil |
| Routing | Google OR-Tools (shortest visiting order), haversine distances | Minahil |
| Admin dashboard | React 19, Vite, Tailwind, Leaflet / Google Maps | Eman Idrees |
| Driver app | Flutter (Android, iPhone, web) | Muhammad Nofal |
| Hardware (optional) | ESP32 + ultrasonic fill sensor + GPS | team |

**Architecture:** one REST API in the middle. The dashboard and the driver app are clients. The backend calls
the ML model when the admin asks for driver suggestions, and OR-Tools when a route is planned. Everything is
stored in the database.

## The AI parts (the proposal asks for at least three)

1. **Driver allocation (Random Forest classifier).** For each task, every available driver gets a score
   (probability of being "suitable"). Features: distance to the bin, availability, current workload, vehicle
   capacity vs. task load, bin fill level, task priority, traffic delay, emergency status, completion rate.
   The admin sees the top drivers with reasons and confirms one; nothing is assigned automatically.
2. **Fill-level forecast (Random Forest regressor).** Predicts when a bin will reach the threshold, so
   collections can be planned ahead.
3. **Emergency reassignment.** When a driver reports a breakdown, traffic or a road blockage, the same model
   ranks replacement drivers for each affected task.
4. **Route optimisation (OR-Tools).** Not machine learning, but an optimisation (operations research) solver:
   it finds the shortest order to visit a driver's bins, starting and ending at the depot.

**Model numbers (say this clearly):** accuracy 0.924, precision 0.941, recall 0.932, F1 0.936 on a test split
of 7,200 rows. These come from **synthetic data**: 12 scenario types x 500 cases x 6 drivers = 36,000 rows,
labelled by a rule plus noise. It shows the pipeline works end to end; it is **not real-world validation**.
Real use would retrain on logged assignments and outcomes. Most important features: distance, availability,
emergency status.

**Why Random Forest?** Works well on small tabular data, handles mixed features without scaling, gives
feature importances (explainable), and is fast to train and run on a normal server.

## How the main flows work

- **Fill levels:** with no IoT hardware, a simulator raises each bin's level using that bin's own
  accumulation rate (percent per hour). It is labelled "Simulated" in the UI. A real ESP32 bin can register
  itself (`POST /sensors/register`) and send readings; the simulator then skips it.
- **Automatic tasks:** when a bin reaches the threshold, one collection task and one alert are created
  (never duplicates while a task is open).
- **Driver app:** shows the driver's tasks and route on a map; the driver starts and completes a task
  (the bin goes back to 0%). While on duty the app sends the GPS position every 30 seconds, and the admin
  sees all drivers on the live map.
- **Emergencies:** the driver reports one; the driver becomes busy; the admin sees affected tasks with
  replacement suggestions, moves them, and marks the emergency resolved.
- **Reports:** summary, collection history, driver performance, emergency stats, fill distribution.

## Security

- Passwords hashed with bcrypt; sign-in returns a JWT; signing out revokes the token.
- Roles: admin and driver. A driver cannot use the admin interface and the other way round ("Access denied").
- Suspended accounts are refused ("Account suspended"). New driver sign-ups wait for admin approval.
- Password reset tokens expire after 15 minutes. Passwords need 8+ characters, upper and lower case and a digit.
- CORS only allows our own frontends. Secrets (secret key, admin password) live in `.env`, never in GitHub.

## Deployment (be exact)

- **Admin dashboard and driver web app:** GitHub Pages (static hosting, HTTPS), fixed links.
- **Backend API and database:** being moved to Microsoft Azure (Azure for Students). Until then it runs on our
  laptop and is published through a Cloudflare tunnel.
- **How the apps find the server:** the current API address is kept in `server.json` in the repository; the
  dashboard and the apps read it, so the links never change for users.
- **Mobile builds:** Android APK built locally; the iPhone build is made by GitHub Actions on every change to
  the driver app and published as a GitHub Release.

## Process (Scrum)

- Jira Scrum project with 11 epics and 38 user stories (131 story points), each with acceptance criteria.
- Sprint 1 - Foundations (1 to 14 December): 22 stories, 71 points, all done, sprint closed.
- Sprint 2 - AI and delivery (15 to 28 December): 16 stories, 60 points; 15 done, cloud deployment in progress.
- Stories are shared evenly and each one is assigned in Jira: Fazal 9 stories (32 points), Minahil 9 (34),
  Eman 10 (32), Nofal 10 (33). The full list per person is in docs/user_stories.md.
- GitHub: one repository; each member commits their own area; GitHub Actions builds the iPhone app.
- Slack: team channels with Jira and GitHub updates.

## Testing

- 92 automated backend tests (pytest), run on SQLite and PostgreSQL: sign-in rules, dustbin CRUD, drivers,
  simulator, tasks, emergencies, reports.
- Flutter: `flutter analyze` clean, app tests pass. Dashboard type-checks and builds.
- Manual end-to-end checks in the browser and on Android and iPhone.

## Limitations and future work

- ML trained on synthetic data; needs real logged data.
- No live traffic data yet; Google Maps road distances only when an API key is set.
- Scale the ESP32 sensor to many bins; push notifications to drivers; multi-depot routes.
