# Driver app on iPhone (TestFlight) and Android (APK)

An iPhone app cannot be built on Windows, and an iPhone only installs apps that Apple has signed.
So the iPhone build runs on a cloud Mac (Codemagic), is signed with your Apple Developer account,
and your teammates install it from **TestFlight** (Apple's official app for test builds).

## What you need
| Thing | Why | Cost |
|---|---|---|
| Apple Developer Program account | signs the app; a free Apple ID cannot share an app | $99 / year; approval can take 1-2 days |
| GitHub repository with this project | Codemagic builds from the repository | free |
| Codemagic account (sign in with GitHub) | cloud Mac that builds the iPhone app | free tier: 500 build minutes a month |
| Backend reachable from the internet | the phones are not on your PC; see "Deploy (Render)" in README | Render free tier |

## One-time setup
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

## Your iPhone teammates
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
