# MOX Billing mobile

The Expo app provides native onboarding, demo sign-in and the MOX billing workspace. The workspace uses the live site at https://moxfandb.amplify.app and requires an internet connection. Demo records are stored on the device. The app opens signed out.

Business sign-in opens the connected live MOX site inside the app. The default origin is `https://moxfandb.amplify.app`. Set `EXPO_PUBLIC_BILLING_ORIGIN` only if deploying the web app at a different HTTPS origin. The login screen and billing workspace stay inside the native app.

## Run during development

Use Expo Go for local development. The release APK opens on its own and does not need a development server.

```powershell
cd mobile
npm ci
npm run check
npm run lint
npx expo start --go --lan
```

Scan the Metro QR code with Expo Go. The same Metro server serves a browser preview, which embeds the live billing workspace.

## Build Android packages

The linked Expo project is [ngo_app/mox-billing](https://expo.dev/accounts/ngo_app/projects/mox-billing). The Android app ID is `com.moxfandb.billing`.

```powershell
$env:EAS_NO_VCS = '1'
$env:EAS_PROJECT_ROOT = (Get-Location).Path
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform android --profile production-apk
npx eas-cli@latest build --platform android --profile production
```

Run these from `mobile`. The preview and production-apk profiles produce installable standalone APKs. Production produces an AAB for Google Play.
