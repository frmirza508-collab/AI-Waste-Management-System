# Driver app on iPhone and Android

An iPhone app cannot be built on Windows, and an iPhone only installs apps that are signed with an Apple ID.
There are two ways: free (below) or paid TestFlight (further down).

## Free: unsigned build + Sideloadly (no paid Apple account)
Limits of a free Apple ID: the app stops opening after **7 days** (install it again, it takes a minute),
and one Apple ID can have at most 3 such apps on a phone. Fine for a demo and the submission.

1. **Build (once per change)**: every push to `main` that changes `driver-app/` builds it by itself on a GitHub Mac
   (or by hand: *Actions* → **iOS app (unsigned)** → *Run workflow*), ~15 minutes once a Mac is free. Each build is
   published as a release, so anyone can download it **without a GitHub login**:
   https://github.com/frmirza508-collab/AI-Waste-Management-System/releases/latest → `ZeroTouch-Driver-iPhone.ipa`.
   GitHub's Macs are free for a public repository.
2. **Install, on any Windows PC** (each iPhone owner can do this, or you with their phone):
   - Install **iTunes** (the version from apple.com, not the Microsoft Store one) and **Sideloadly** (sideloadly.io).
   - Connect the iPhone with a cable, unlock it, tap *Trust this computer*.
   - Open Sideloadly, drag in the .ipa, type the phone owner's **own Apple ID**, click *Start*.
     (Use a separate free Apple ID if you prefer not to type your main one into a third-party tool.)
   - On the iPhone: *Settings → General → VPN & Device Management* → tap the Apple ID → *Trust*.
   - iOS 16+: *Settings → Privacy & Security → Developer Mode* → on, restart the phone.
   - First start: allow *Local Network* if the server runs on a PC on the same Wi-Fi, then on the sign-in screen
     tap the server button (top right) and enter the server address, e.g. `http://192.168.1.116:8000`.
3. After 7 days: connect again and press *Start* in Sideloadly (data in the app is kept).

## Paid: TestFlight (Apple Developer account, $99/year)
No 7-day limit; teammates install from the **TestFlight** app with an email invite. The build runs on a cloud Mac
(Codemagic, `codemagic.yaml`) and is signed with the developer account.

### What you need
| Thing | Why | Cost |
|---|---|---|
| Apple Developer Program account | signs the app; a free Apple ID cannot share an app | $99 / year; approval can take 1-2 days |
| GitHub repository with this project | Codemagic builds from the repository | free |
| Codemagic account (sign in with GitHub) | cloud Mac that builds the iPhone app | free tier: 500 build minutes a month |
| Backend reachable from the internet | the phones are not on your PC; see "Deploy (Render)" in README | Render free tier |

### One-time setup
1. **Apple**: enrol at developer.apple.com/programs. Then in App Store Connect (appstoreconnect.apple.com):
   - *Apps* → **+** → New app: platform iOS, name *Zero Touch Driver*, bundle ID `com.fyp.wastemanagement.driverApp`
     (register it under *Certificates, Identifiers & Profiles → Identifiers* if it is not in the list), SKU `zt-driver`.
   - Copy the app's **Apple ID** number (App information page) into `codemagic.yaml` → `APP_STORE_APPLE_ID`.
   - *Users and Access → Integrations → App Store Connect API* → generate a key with the **App Manager** role.
     Download the .p8 file (only once!) and note the Issuer ID and Key ID.
2. **Codemagic**: sign in with GitHub, add the repository.
   *Team settings → Integrations → Developer Portal* → add the API key (Issuer ID, Key ID, .p8) and name it
   `ZeroTouch ASC key` (the same name as in `codemagic.yaml`).
   *Code signing identities → iOS certificates* → **Generate certificate** (type: Apple Distribution).
3. Push the project to GitHub, then in Codemagic start the workflow **Driver app - iOS to TestFlight**.
   About 15-20 minutes later the build shows up in App Store Connect → TestFlight.

### Your iPhone teammates (TestFlight)
1. App Store Connect → *Users and Access* → add each teammate (role: Developer or Marketing is enough).
2. TestFlight → *Internal Testing* → create a group, add them. No Apple review is needed for internal testers.
3. They get an email, install the **TestFlight** app from the App Store, tap *Accept*, then *Install*.
   Each build works for 90 days; a new build from Codemagic arrives in TestFlight automatically.

## Your Android teammate
Send `release/ZeroTouch-Driver.apk` (WhatsApp, Drive, USB). On the phone: open the file, allow
"Install unknown apps" for the app that opened it, tap *Install*.

## Server address in the app
On the login screen, tap the server button and enter the backend URL:
- deployed backend: `https://<your-render-service>.onrender.com`
- or, for a quick test on the same Wi-Fi as the PC running the backend: `http://<PC IP>:8000`
  (start the backend with `--host 0.0.0.0` so other devices can reach it).

Each teammate needs a driver account: the admin creates it on the Drivers page (or the driver registers in the app
and the admin approves it).
