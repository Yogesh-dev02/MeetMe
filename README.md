# Meet Me for Android — 1.4 release candidate

Native Java / Android System WebView for https://meetme-community.pages.dev/. Android 8.0+ (API 26), target API 36, Gradle JDK 17, Android SDK Platform 36. It loads the live web app; a network connection is required.

## Build and verify (Windows)

Open this folder in Android Studio. Install Android SDK Platform 36 and Build Tools 36.0.0, choose Gradle JDK 17, then Sync.

```bat
gradlew.bat :app:assembleDebug :app:lintDebug :app:bundleRelease
```

The APK is under `app\build\outputs\apk\debug\`; the release AAB is unsigned until you configure signing. Use **Build → Generate Signed Bundle / APK** with your existing private upload/release key. Never commit your keystore or passwords. A differently signed APK cannot update the existing install; test installation and upgrade behavior using the actual previous signing certificate.

## Android push notification setup

1. Create or select the Firebase project, register the existing application ID `io.github.yogeshdev02.meetme`, and place its matching `google-services.json` in `app/` locally. Do not embed server credentials in the app. Without this file, the project can build for camera/web testing, but native push cannot work.
2. Set Supabase Edge Function secret `MEET_FCM_SERVICE_ACCOUNT` to the Firebase service account JSON (server only), enable the FCM HTTP v1 API and deploy the matching `meet-push` function from the main branch. Use the existing webhook/DB setup. See the web repository's push README.
3. Run the configured APK, sign in, open Notifications or Settings, enable Android notifications, grant Android permission, and press Send test notification. Close the app normally, then send a message with a second account and verify the lock screen/shade. Tapping it should open Messages. A force-stopped app, Android battery restrictions, unavailable Google Play services or revoked permissions can prevent delivery. Token rotation re-registers on reopening.
4. Sign out and confirm the previous account's push is no longer displayed; sign in as a different user and repeat.

## Release gate
- On a real 2 GB RAM Android phone: capture and retake front/rear photos, save to Gallery (Android 10+; Android 8/9 uses Save dialog), create a post, open older chat messages, switch foreground/background, test calls and native alerts. Profile memory and responsiveness using Android Studio.
- Build a signed APK/AAB from this branch, confirm manifest versionName 1.4 / versionCode 5 and the signing fingerprint, test upgrade from your old APK, and publish only after privacy/data safety and store checks.
- Upload the signed APK as `Meet-Me-1.4.apk` to the web deployment. Only then set `release.json` on main to versionName 1.4, versionCode 5, channel release, apk Meet-Me-1.4.apk. This makes earlier installed builds show **Download latest version**. Never advertise an unuploaded binary. For a Play Store publication also use Play's own update mechanism.

The Gradle wrapper is Gradle 8.11.1; debug and unsigned build outputs are for testing only.
