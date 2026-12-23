#!/bin/zsh
# Builds the signed APK on this Mac, with the tools of Android Studio.
#
#   scripts/apk.sh              # the real server
#   scripts/apk.sh <address>    # a test build aimed at another one
#
# Kept out of the repository, in ~/.config/finance-monitor-app/:
#   server                the address of the real server
#   signing.jks, password the signature. Without it phones refuse updates
#                         and the app has to be removed: keep a copy.
set -euo pipefail
cd "${0:A:h}/.."
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
CONF="$HOME/.config/finance-monitor-app"

if [[ $# -gt 0 ]]; then
  SERVER="$1" SUFFIX="-test" APP_VARIANT=test
elif [[ -f "$CONF/server" ]]; then
  SERVER="$(<"$CONF/server")" SUFFIX="" APP_VARIANT=
else
  echo "Write the server address in $CONF/server" >&2
  exit 1
fi

if [[ ! -f "$CONF/signing.jks" ]]; then
  mkdir -p "$CONF" && chmod 700 "$CONF"
  (umask 077; openssl rand -hex 24 > "$CONF/password")
  # From a variable and not on the command line, which `ps` shows.
  SIGNING_PASSWORD="$(<"$CONF/password")" "$JAVA_HOME/bin/keytool" -genkeypair \
    -keystore "$CONF/signing.jks" -alias finance-monitor -keyalg RSA -keysize 4096 -validity 10000 \
    -dname "CN=Finance Monitor" -storepass:env SIGNING_PASSWORD
  chmod 600 "$CONF/signing.jks"
  echo "Created the signature in $CONF: keep a copy."
fi

export EXPO_PUBLIC_API_URL="$SERVER" APP_VARIANT
npx expo prebuild -p android --clean --no-install
P="$(<"$CONF/password")"
cd android
env "ORG_GRADLE_PROJECT_android.injected.signing.store.file=$CONF/signing.jks" \
    "ORG_GRADLE_PROJECT_android.injected.signing.store.password=$P" \
    "ORG_GRADLE_PROJECT_android.injected.signing.key.alias=finance-monitor" \
    "ORG_GRADLE_PROJECT_android.injected.signing.key.password=$P" \
    ./gradlew app:assembleRelease -PreactNativeArchitectures=arm64-v8a --console=plain -q
cd ..
NAME="dist/finance-monitor-$(npx expo config --json | node -p 'JSON.parse(require("fs").readFileSync(0)).version')$SUFFIX.apk"
mkdir -p dist
cp android/app/build/outputs/apk/release/app-release.apk "$NAME"
BUILD_TOOLS="$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" | sort -V | tail -1)"
"$BUILD_TOOLS/apksigner" verify --print-certs "$NAME" 2>/dev/null | grep -E "DN|SHA-256" | head -2
ls -lh "$NAME"
