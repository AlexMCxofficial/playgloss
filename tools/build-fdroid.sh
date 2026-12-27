set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}"
: "${NDK_HOME:?Set NDK_HOME to the Android NDK}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_NDK_HOME="$NDK_HOME"
export PATH="$HOME/.cargo/bin:$PATH"
node tools/check-release-version.js
node tools/run-tests.js
cd native
npm ci
npx --no-install tauri android init --ci
cp -R src-tauri/icons/android/. src-tauri/gen/android/app/src/main/res/
python3 ../tools/configure-android.py
npx --no-install tauri android build --apk --ci
APK=src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk
test -s "$APK"
BT="$ANDROID_HOME/build-tools/36.0.0"
ID=$(node -p 'require("./src-tauri/tauri.conf.json").identifier')
VERSION=$(node -p 'require("./src-tauri/tauri.conf.json").version')
CODE=$(node -p 'require("./src-tauri/tauri.conf.json").bundle.android.versionCode')
"$BT/aapt" dump badging "$APK" | grep -F "name='$ID' versionCode='$CODE' versionName='$VERSION'"
"$BT/aapt" dump badging "$APK" | grep -x "targetSdkVersion:'36'"
if "$BT/apksigner" verify "$APK"; then
  echo "Expected an unsigned APK"
  exit 1
fi
sha256sum "$APK"