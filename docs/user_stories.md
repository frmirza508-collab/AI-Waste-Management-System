# User stories

AI-Based Zero Touched Management System for Waste Management. 38 stories in 11 epics. Jira import file: `docs/jira/user_stories.csv` (see "Importing into Jira" below).

| Owner | Stories | Points |
|---|---|---|
| Fazal Raheem | 17 | 58 |
| Minahil | 7 | 28 |
| Eman Idrees | 7 | 23 |
| Nofal | 7 | 22 |
| **Total** | **38** | **131** |

## E1. Accounts and access

Sign-in for admins and drivers, account management and password recovery.

### Sign in to the right interface

As an admin or driver, I want to sign in with my email and password, so that I only reach the interface that belongs to my role.

Owner: Fazal Raheem · Priority: Highest · Story points: 5

Acceptance criteria:

- Wrong email or password gives "Invalid email or password" (401).
- A suspended account gives "Account suspended" (403), checked before the role.
- A driver signing in to the admin interface (or the other way round) gives "Access denied" (403).
- A correct sign-in returns a JWT that the dashboard and the app keep for later requests.

### Sign out

As a signed-in user, I want to sign out, so that nobody else can use my session on this device.

Owner: Fazal Raheem · Priority: High · Story points: 2

Acceptance criteria:

- Signing out revokes the token on the server (its jti is stored as revoked).
- A revoked token is refused on the next request and the user is sent to the sign-in page.

### Reset a forgotten password

As a user who forgot the password, I want to request a reset and set a new password, so that I can get back into my account.

Owner: Fazal Raheem · Priority: High · Story points: 3

Acceptance criteria:

- Forgot password always answers with the same generic message, whether the email exists or not.
- A reset token expires after 15 minutes and works once.
- The new password must have 8+ characters with an upper-case letter, a lower-case letter and a digit.

### Change my password and profile

As a signed-in user, I want to change my name, email, phone and password, so that my account details stay correct.

Owner: Fazal Raheem · Priority: Medium · Story points: 2

Acceptance criteria:

- Changing the password needs the current password.
- The email must not belong to another account.
- Available on the admin Profile page and in the driver app.

### Create admin and driver accounts

As an admin, I want to create admin accounts and driver accounts linked to a driver profile, so that the team can use the system.

Owner: Fazal Raheem · Priority: High · Story points: 3

Acceptance criteria:

- Only admins can create accounts.
- A driver account is linked to its driver profile (code DRV-001, DRV-002, ...).
- The first admin is created only from FIRST_ADMIN_EMAIL / FIRST_ADMIN_PASSWORD in .env; no other data is seeded.

### Let drivers register themselves

As a new driver, I want to create my account from the app, so that I do not have to wait for the admin to type my details.

Owner: Fazal Raheem · Priority: Medium · Story points: 3

Acceptance criteria:

- "New driver? Create an account" on the app's sign-in screen.
- The new account cannot sign in until an admin activates it on the Accounts page.

### Suspend, reactivate and reset accounts

As an admin, I want to suspend or reactivate accounts and reset a user's password, so that I control who can use the system.

Owner: Fazal Raheem · Priority: Medium · Story points: 2

Acceptance criteria:

- An admin cannot suspend their own account.
- A suspended user is refused at sign-in with "Account suspended".

## E2. Drivers and vehicles

The fleet: driver profiles, vehicles and who is on duty.

### Manage drivers

As an admin, I want to add, edit, search and remove drivers, so that the driver list matches the real team.

Owner: Fazal Raheem · Priority: High · Story points: 3

Acceptance criteria:

- Each driver gets a code DRV-%03d.
- Search by name, code or phone; filter by availability.
- A driver with open tasks cannot be deleted (409 with a clear message).

### Manage vehicles

As an admin, I want to add, edit and remove vehicles and give each one to a driver, so that I know which truck each driver uses.

Owner: Fazal Raheem · Priority: High · Story points: 3

Acceptance criteria:

- Plate number is unique.
- Capacity is stored and used by the allocation model.

### Go on and off duty

As a driver, I want a big on-duty switch in the app, so that I only get tasks while I am working.

Owner: Nofal · Priority: High · Story points: 2

Acceptance criteria:

- The switch changes availability on the server.
- During an open emergency the driver stays busy and the app explains that the admin will resolve it.

## E3. Dustbins and fill levels

Dustbins, simulated fill levels and real sensor devices.

### Add and manage dustbins

As an admin, I want to add dustbins with location, capacity and accumulation rate, so that the system knows what to monitor.

Owner: Fazal Raheem · Priority: Highest · Story points: 3

Acceptance criteria:

- Each dustbin gets a code BIN-%03d and starts at 0%.
- Dustbins can be edited, activated, deactivated and removed.
- With no dustbins, the page shows "No dustbins yet. Add the first one" instead of fake data.

### Simulate fill levels

As an admin, I want fill levels to rise from each dustbin's own accumulation rate, so that the system can be shown without IoT hardware.

Owner: Fazal Raheem · Priority: Highest · Story points: 5

Acceptance criteria:

- The simulator uses only each dustbin's real accumulation rate; no random or demo data.
- Simulated values are labelled "Simulated" everywhere in the UI.
- The simulator can be switched on or off and sped up in Settings.

### See which bins need collection

As an admin, I want the latest fill level of every bin with a needs-collection flag, so that I know what to empty first.

Owner: Fazal Raheem · Priority: High · Story points: 3

Acceptance criteria:

- A bin needs collection when its fill is at or above the threshold (default 80%).
- The response includes accumulation rate, is_simulated and the threshold in use.

### Register real sensor bins

As a team member with an ESP32 fill sensor and GPS, I want the bin to register itself and send readings, so that real bins work next to simulated ones.

Owner: Fazal Raheem · Priority: Medium · Story points: 5

Acceptance criteria:

- POST /sensors/register (or a reading with device_id and lat/lng) creates BIN-%03d with the device id.
- The bin's position follows the GPS when it moves more than 20 m.
- The simulator skips sensor bins and the dashboard marks them "Sensor".

### Forecast when a bin will be full

As an admin, I want a forecast of when each bin will reach the threshold, so that I can plan collections ahead.

Owner: Minahil · Priority: Low · Story points: 3

Acceptance criteria:

- Forecast endpoint per bin, with the model's details.
- The model can be retrained from the admin side.

## E4. Collection tasks and alerts

Tasks created when a bin is full, and the alerts that go with them.

### Create a task when a bin is full

As an admin, I want a collection task and an alert created automatically when a bin reaches the threshold, so that no full bin is missed.

Owner: Fazal Raheem · Priority: Highest · Story points: 5

Acceptance criteria:

- Exactly one open task per bin; no duplicates while one is open.
- An alert appears in Notifications with the bin and its fill level.

### Assign and cancel tasks

As an admin, I want to assign a task to a driver or cancel it, so that the work is shared out correctly.

Owner: Eman Idrees · Priority: High · Story points: 3

Acceptance criteria:

- Tasks page lists open, assigned, in-progress and closed tasks.
- Assigning uses the AI suggestion or a driver chosen by hand.

### Work through my tasks

As a driver, I want to see my tasks and mark them started and completed, so that the admin knows what is done.

Owner: Nofal · Priority: Highest · Story points: 3

Acceptance criteria:

- Completing a task empties the bin (fill back to 0%).
- Only the assigned driver can start or complete a task.

### Read notifications

As an admin, I want a list of alerts with an unread count, so that I notice new full bins and emergencies.

Owner: Eman Idrees · Priority: Medium · Story points: 2

Acceptance criteria:

- Unread count in the top bar.
- Mark one or all notifications as read.

## E5. AI driver allocation

Random Forest model that suggests the best driver for a task (trained on synthetic data).

### Generate a synthetic training dataset

As the ML developer, I want a scenario generator that produces labelled allocation cases, so that the model can be trained without real history.

Owner: Minahil · Priority: High · Story points: 5

Acceptance criteria:

- 12 scenario types x 500 cases = 36,000 rows written to CSV.
- The data and every result from it are labelled as synthetic, not real-world validation (docs/ml_report.md).

### Train the Random Forest allocation model

As the ML developer, I want to preprocess the data and train a Random Forest, so that the system can rank drivers for a task.

Owner: Minahil · Priority: High · Story points: 5

Acceptance criteria:

- Features include distance, workload, vehicle capacity, availability and emergency status.
- Accuracy and other metrics are reported as synthetic results.
- The admin can retrain the model.

### Suggest the best driver for a task

As an admin, I want the top drivers for a task with the reason for each, so that I can assign it quickly and fairly.

Owner: Minahil · Priority: Highest · Story points: 3

Acceptance criteria:

- Suggestions are ranked by model score and show short reasons (for example "has an open emergency").
- Nothing is assigned until the admin confirms.

## E6. Route optimisation

Shortest collection route per driver with Google OR-Tools.

### Plan the shortest route per driver

As an admin, I want an optimised route for each driver from the depot through their assigned bins, so that collection takes less time and fuel.

Owner: Minahil · Priority: High · Story points: 5

Acceptance criteria:

- Google OR-Tools solves the route.
- Distances use haversine; road distances are used when a Google key is set.
- The route is shown on a map with the stop order.

### Follow my route in the app

As a driver, I want to see my route and stops on a map in the app, so that I know where to go next.

Owner: Nofal · Priority: High · Story points: 3

Acceptance criteria:

- Google map when built with a Maps key, OpenStreetMap otherwise.
- Place search on the map.

## E7. Emergencies and reassignment

Driver emergencies, replacement suggestions and moving tasks.

### Report an emergency

As a driver, I want to report a breakdown, heavy traffic or road blockage with my location, so that my tasks are not left waiting.

Owner: Nofal · Priority: Highest · Story points: 3

Acceptance criteria:

- Emergency types: vehicle breakdown, heavy traffic, road blockage, other.
- Reporting marks the driver busy and alerts the admin.
- The driver sees their past reports in the app.

### Move a driver's tasks to someone else

As an admin, I want replacement-driver suggestions for every affected task and to move one or all tasks, so that collections continue during an emergency.

Owner: Minahil · Priority: Highest · Story points: 5

Acceptance criteria:

- Suggestions come from the allocation model.
- Tasks move only after the admin confirms; every move is saved in the reassignment history.

### Resolve an emergency

As an admin, I want to mark an emergency resolved, so that the driver becomes available again.

Owner: Eman Idrees · Priority: High · Story points: 2

Acceptance criteria:

- "Mark resolved" in the emergency's panel; the driver's availability returns to available.
- The page's Show filter (Open / Resolved / All reports) is clearly only a filter.
- On phones the panel scrolls into view when a report is picked.

## E8. Admin dashboard

React web console for the admin.

### See the city at a glance

As an admin, I want a dashboard with real counts, fill levels and a setup checklist, so that I know the system's state when I open it.

Owner: Eman Idrees · Priority: High · Story points: 5

Acceptance criteria:

- Only real API data; empty, loading and error states with retry.
- Street scene and 3D bins show the real fill levels; simulated values are labelled.

### Find places on the maps

As an admin, I want to search for a place on every map, so that I can place bins and check routes quickly.

Owner: Eman Idrees · Priority: Medium · Story points: 3

Acceptance criteria:

- Google Places with a key, Nominatim (OpenStreetMap) without one.

### Use the dashboard on a phone and at night

As an admin, I want the dashboard to work on a phone and in dark mode, so that I can use it anywhere.

Owner: Eman Idrees · Priority: Medium · Story points: 3

Acceptance criteria:

- Responsive layout with a menu button on small screens.
- Light and dark theme, remembered between visits.

## E9. Driver mobile app

Flutter app for drivers on Android and iPhone.

### Connect to the server from any network

As a driver, I want the app to find the server by itself on any Wi-Fi or mobile data, so that I never type a server address.

Owner: Nofal · Priority: Highest · Story points: 5

Acceptance criteria:

- The app reads the current address from server.json on GitHub (GitHub API first, raw file as fallback).
- When the server does not answer or answers 502/503/504, the app looks the address up again and retries once.
- A typed address under the server button still wins; "Use default" goes back to automatic.

### Manage my account in the app

As a driver, I want to see my profile, change my password, reset a forgotten password and sign out in the app.

Owner: Nofal · Priority: High · Story points: 3

Acceptance criteria:

- Clear messages for suspended accounts and wrong interface.
- Profile shows the server in use.

### Install the app on Android and iPhone

As a driver, I want an Android APK and an iPhone build, so that I can use the app on my phone.

Owner: Nofal · Priority: High · Story points: 3

Acceptance criteria:

- Release APK built from the Flutter project.
- Unsigned iPhone IPA built by GitHub Actions on every driver-app change and published as a Release (install with Sideloadly).
- The same app also runs in the browser at a fixed GitHub Pages address (Add to Home Screen on iPhone).

## E10. Reports and settings

Reports for the admin and system-wide settings.

### View reports

As an admin, I want reports on collections, driver performance, emergencies and fill distribution, so that I can judge how the service is doing.

Owner: Eman Idrees · Priority: Medium · Story points: 5

Acceptance criteria:

- Summary, collection history, driver performance, emergency stats and fill distribution.
- Empty states when there is no data yet; no made-up numbers.

### Change system settings

As an admin, I want to set the fill threshold, the simulator (on/off, speed) and the depot location, so that the system fits our city.

Owner: Fazal Raheem · Priority: Medium · Story points: 3

Acceptance criteria:

- Settings are stored in the database and used by tasks, simulator and routes.
- Defaults come from .env until the admin changes them.

## E11. Deployment and quality

Running the system for others to use, builds and automated tests.

### Give the team a public link without paid hosting

As the team, we want the system reachable from anywhere without a card, so that drivers, admins and examiners can use it.

Owner: Fazal Raheem · Priority: High · Story points: 5

Acceptance criteria:

- scripts/go_public.py serves dashboard, API and driver web app from this PC through a free ssh tunnel.
- The next tunnel opens before the old one ends; the current link is pushed to server.json.
- Fixed GitHub Pages addresses for the dashboard (/admin/) and the driver web app follow the link by themselves.

### Automated tests

As a developer, I want automated tests for the backend and the app, so that changes do not break sign-in, dustbins, drivers or the simulator.

Owner: Fazal Raheem · Priority: High · Story points: 3

Acceptance criteria:

- pytest with in-memory SQLite (StaticPool) overriding get_db; also run against PostgreSQL.
- flutter analyze is clean and flutter test passes.

### Project documentation

As an examiner or new team member, I want setup, API, data model and ML documentation, so that I can understand and run the project.

Owner: Minahil · Priority: Medium · Story points: 2

Acceptance criteria:

- README, docs/setup.md, docs/api.md (from OpenAPI), docs/er_summary.md, docs/ml_report.md, docs/ios.md, docs/device.md.

## Importing into Jira

1. In the Jira project: **Settings (gear) > System > External system import > CSV**, or from the project's issue list **... > Import issues from CSV**.
2. Choose `docs/jira/user_stories.csv`, encoding UTF-8, delimiter comma.
3. Map the columns: Issue ID > Issue ID, Issue Type > Issue Type, Summary > Summary, Description > Description, Parent > Parent (links each story to its epic), Priority > Priority, Story Points > Story point estimate, both Labels columns > Labels.
4. Start the import. Epics are created first, then the stories under them.

The owner of each story is in its labels (fazal, minahil, eman, nofal); assign the issues to the teammates' Jira accounts after the import.
