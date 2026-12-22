#!/usr/bin/env bash
# Vérifie la signature et l'alignement de l'APK release.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -f .env.local ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env.local
  set +a
fi
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"

APK="${1:-android/app/build/outputs/apk/release/app-release.apk}"
if [[ ! -f "$APK" ]]; then
  echo "APK introuvable : $APK" >&2
  exit 1
fi

BUILD_TOOLS="$(find "$ANDROID_HOME/build-tools" -maxdepth 1 -mindepth 1 -type d | sort -V | tail -n 1)"
APKSIGNER="$BUILD_TOOLS/apksigner"
ZIPALIGN="$BUILD_TOOLS/zipalign"

"$APKSIGNER" verify --print-certs "$APK"
"$ZIPALIGN" -c -v 4 "$APK" >/dev/null
echo "Signature et alignement OK : $APK"
