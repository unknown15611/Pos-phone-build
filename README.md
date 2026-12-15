# Mobile Shop POS: Android build

This repository turns the Mobile Shop POS web app into an Android APK.

- `web/`: the POS web app source. `node web/build.js` joins `head.html`, `js/*.js` and `tail.html` into `web/index.html`.
- `android/`: a small Android app (a WebView) that bundles the web app inside the APK. The app starts without a network and needs no hosting.
- `scripts/build-apk.sh`: builds the web app, copies it into the Android assets and runs Gradle.
- `scripts/publish-log.sh`: copies each build log to the `ci-logs` branch.
- `.github/workflows/build-apk.yml`: runs on every push to `main`.

## Get the APK

Each successful build on `main` updates the release `apk-latest`:

- Release page: https://github.com/unknown15611/Pos-phone-build/releases/tag/apk-latest
- Direct download: https://github.com/unknown15611/Pos-phone-build/releases/download/apk-latest/pos-phone.apk

To install, download `pos-phone.apk` on an Android phone (Android 7.0 or newer), open it and allow installs from this source when asked.

## Release signing (recommended)

Without the secrets below, the APK is signed with the debug key. The debug key can change between builds, so installing a newer build may first require uninstalling the app, and uninstalling deletes its local data. To use a stable key, create one once and add four repository secrets:

1. Create the keystore on your computer (keep the file and passwords safe):

   ```
   keytool -genkeypair -v -keystore posphone-release.p12 -storetype PKCS12 -alias posphone -keyalg RSA -keysize 2048 -validity 10000
   ```

2. Encode the file as one line of text: `base64 -w0 posphone-release.p12` (on macOS: `base64 -i posphone-release.p12 | tr -d '\n'`).
3. In GitHub, open Settings, then Secrets and variables, then Actions, and add these repository secrets:
   - `ANDROID_KEYSTORE_B64`: the text from step 2
   - `ANDROID_KEYSTORE_PASSWORD`: the keystore password
   - `ANDROID_KEY_ALIAS`: `posphone`
   - `ANDROID_KEY_PASSWORD`: the key password

Never commit the `.p12` file or its passwords. `.gitignore` blocks `*.p12`, `*.jks` and `*.keystore`.

## Known limits of the APK

- Google sign-in and Google Drive backup do not work inside the app, because Google blocks sign-in in embedded web views. Login with email and password, and the local backup, do not depend on Google.
- Camera barcode scanning needs the web view to support the BarcodeDetector API, which may not be available. If it is not, use a keyboard or USB scanner, or type the code.
- The customer display window (the second screen) is not available in the app.
- The app keeps its data in its own storage. Uninstalling the app deletes that data, so keep local backups.

## Build locally

```
cd web && node build.js
cd .. && bash scripts/build-apk.sh
```

The local build needs JDK 17, Gradle 8.9 and the Android SDK (platform 34, build-tools 34.0.0).
