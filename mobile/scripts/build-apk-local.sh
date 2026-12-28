#!/usr/bin/env bash
set -euo pipefail

# Run inside an Android SDK container with /source (read-only) and /output mounted.
mkdir -p /work
rsync -a --exclude node_modules --exclude builds --exclude .expo --exclude android /source/ /work/
cd /work
export CI=1 EXPO_NO_TELEMETRY=1
npm ci --no-audit --no-fund
npx expo prebuild --platform android --no-install
cd android
./gradlew :app:assembleRelease --no-daemon --console=plain

apk=/work/android/app/build/outputs/apk/release/app-release.apk
test -s "$apk"
tools="${ANDROID_HOME}/build-tools/37.0.0"
"$tools/zipalign" -f -p 4 "$apk" /work/mox-aligned.apk

node <<'NODE'
const fs = require('fs')
const key = JSON.parse(fs.readFileSync('/work/credentials.json', 'utf8')).android.keystore
fs.writeFileSync('/tmp/mox-storepass', key.keystorePassword, { mode: 0o600 })
fs.writeFileSync('/tmp/mox-keypass', key.keyPassword, { mode: 0o600 })
fs.writeFileSync('/tmp/mox-keyalias', key.keyAlias, { mode: 0o600 })
NODE

"$tools/apksigner" sign \
  --ks /work/credentials/android/keystore.jks \
  --ks-key-alias "$(cat /tmp/mox-keyalias)" \
  --ks-pass file:/tmp/mox-storepass \
  --key-pass file:/tmp/mox-keypass \
  --out /output/mox-billing-v1.0.1.apk /work/mox-aligned.apk
"$tools/apksigner" verify --verbose --print-certs /output/mox-billing-v1.0.1.apk
"$tools/aapt" dump badging /output/mox-billing-v1.0.1.apk | head -n 3
rm -f /tmp/mox-storepass /tmp/mox-keypass /tmp/mox-keyalias
