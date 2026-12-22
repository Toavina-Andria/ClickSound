#!/usr/bin/env bash
# Installe l'APK sur l'appareil connecté (ou l'émulateur).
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
ADB="${ANDROID_HOME}/platform-tools/adb"

APK="${1:-android/app/build/outputs/apk/release/app-release.apk}"
"$ADB" devices
"$ADB" install -r "$APK"
