#!/usr/bin/env bash
# Builds pos-phone.apk: web app -> Android assets -> Gradle release build.
# Runs in GitHub Actions (.github/workflows/build-apk.yml). It also works on a machine
# with Node 18+, JDK 17, Gradle 8.9 and the Android SDK (platform 34, build-tools 34.0.0).
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP="${RUNNER_TEMP:-$(mktemp -d)}"
CI_LOG="$TMP/ci.log"
: > "$CI_LOG"
exec > >(tee -a "$CI_LOG") 2>&1
trap 'echo "BUILD FAILED at line ${LINENO}: ${BASH_COMMAND}"' ERR

FIREBASE_BASE="https://www.gstatic.com/firebasejs/10.12.2"
FIREBASE_FILES=(firebase-app-compat.js firebase-auth-compat.js firebase-firestore-compat.js)
ASSETS="$ROOT/android/app/src/main/assets/www"

echo "== 1/5 build the web app"
(cd "$ROOT/web" && node build.js)
test -s "$ROOT/web/index.html"
echo "index.html: $(wc -c < "$ROOT/web/index.html") bytes"

echo "== 2/5 bundle the web app into the APK assets"
rm -rf "$ASSETS"
mkdir -p "$ASSETS/vendor/firebase"
cp "$ROOT/web/index.html" "$ROOT/web/manifest.json" "$ROOT/web/icon-192.png" "$ROOT/web/icon-512.png" "$ASSETS/"
for f in "${FIREBASE_FILES[@]}"; do
  curl -fsSL --retry 3 "$FIREBASE_BASE/$f" -o "$ASSETS/vendor/firebase/$f"
  test -s "$ASSETS/vendor/firebase/$f"
done
# The Firebase SDK is loaded from the APK instead of the network.
sed -i "s#${FIREBASE_BASE}/#vendor/firebase/#g" "$ASSETS/index.html"
# The service worker is not used in the APK, because every file is already inside it.
node -e '
  const fs = require("fs");
  const file = process.argv[1];
  const src = fs.readFileSync(file, "utf8");
  fs.writeFileSync(file, src.split("navigator.serviceWorker.register(\"sw.js\")").join("Promise.resolve()"));
' "$ASSETS/index.html"
if grep -q "gstatic.com/firebasejs" "$ASSETS/index.html"; then
  echo "warning: a Firebase URL was not rewritten"
fi

echo "== 3/5 Android SDK components"
SDK_DIR="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
SDKMANAGER="$(command -v sdkmanager || true)"
if [ -z "$SDKMANAGER" ] && [ -n "$SDK_DIR" ] && [ -x "$SDK_DIR/cmdline-tools/latest/bin/sdkmanager" ]; then
  SDKMANAGER="$SDK_DIR/cmdline-tools/latest/bin/sdkmanager"
fi
if [ -n "$SDKMANAGER" ]; then
  (yes | "$SDKMANAGER" --licenses > /dev/null 2>&1) || true
  "$SDKMANAGER" "platforms;android-34" "build-tools;34.0.0" \
    || echo "warning: sdkmanager could not install platform 34 or build-tools 34.0.0"
else
  echo "warning: sdkmanager not found; using the SDK that is already installed"
fi

echo "== 4/5 release signing"
if [ -n "${ANDROID_KEYSTORE_B64:-}" ]; then
  KS="$TMP/release.p12"
  printf '%s' "$ANDROID_KEYSTORE_B64" | base64 -d > "$KS"
  export KEYSTORE_PATH="$KS"
  export KEYSTORE_PASSWORD="${ANDROID_KEYSTORE_PASSWORD:-}"
  export KEY_ALIAS="${ANDROID_KEY_ALIAS:-}"
  export KEY_PASSWORD="${ANDROID_KEY_PASSWORD:-}"
  echo "signing with the release keystore from the repository secrets"
else
  unset KEYSTORE_PATH
  echo "no ANDROID_KEYSTORE_B64 secret: signing with the debug key"
fi

echo "== 5/5 Gradle release build"
(cd "$ROOT/android" && gradle --no-daemon --console=plain :app:assembleRelease)
APK="$(find "$ROOT/android/app/build/outputs/apk" -name '*.apk' -print -quit)"
test -n "$APK"
cp "$APK" "$ROOT/pos-phone.apk"
echo "pos-phone.apk: $(wc -c < "$ROOT/pos-phone.apk") bytes, sha256 $(sha256sum "$ROOT/pos-phone.apk" | cut -d' ' -f1)"
if [ -n "$SDK_DIR" ]; then
  APKSIGNER="$(find "$SDK_DIR/build-tools" -name apksigner -print -quit 2>/dev/null || true)"
  if [ -n "$APKSIGNER" ]; then
    "$APKSIGNER" verify --print-certs "$ROOT/pos-phone.apk" || true
  fi
fi
echo "BUILD OK"
