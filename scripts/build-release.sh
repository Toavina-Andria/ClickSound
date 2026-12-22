#!/usr/bin/env bash
# Build release 100 % local : aucune configuration Java/Android globale n'est modifiée.
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ -f .env.local ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env.local
  set +a
fi

if [[ -n "${CLICKSOUND_JAVA_HOME:-}" ]]; then
  export JAVA_HOME="$CLICKSOUND_JAVA_HOME"
fi
export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"

echo "Java utilisé : $("$JAVA_HOME/bin/java" -version 2>&1 | head -n 1)"

if [[ ! -f android/gradlew ]]; then
  echo "Génération du projet natif (Continuous Native Generation)…"
  npx expo prebuild --platform android --clean
fi

# Le plugin React Native snapshotne les sources JS/TS depuis la racine du dépôt.
# Le prefix Wine (desktop/.wine) contient un lien `dosdevices/z: -> /` : Gradle
# le suit jusque dans la racine du système et épuise son tas. On le sort donc
# temporairement du dépôt, puis on le restaure quel que soit le résultat du build.
WINE_PREFIX="$PWD/desktop/.wine"
WINE_HOLD=""
restaurer_wine() {
  if [[ -n "$WINE_HOLD" && -d "$WINE_HOLD" ]]; then
    if [[ -e "$WINE_PREFIX" ]]; then
      rm -rf "$WINE_PREFIX"
    fi
    mv "$WINE_HOLD" "$WINE_PREFIX"
  fi
}
if [[ -d "$WINE_PREFIX" ]]; then
  WINE_HOLD="$(mktemp -d "$(dirname "$PWD")/.clicksound-wine-hold.XXXXXX")"
  rmdir "$WINE_HOLD"
  mv "$WINE_PREFIX" "$WINE_HOLD"
  trap restaurer_wine EXIT
fi

GRADLE_JVM_ARGS="${CLICKSOUND_GRADLE_JVM_ARGS:--Xmx4096m -XX:MaxMetaspaceSize=1024m}"
chmod +x android/gradlew
android/gradlew \
  -Dorg.gradle.jvmargs="$GRADLE_JVM_ARGS" \
  -Pkotlin.compiler.execution.strategy=in-process \
  --no-daemon \
  --max-workers=1 \
  --no-watch-fs \
  -p android \
  :app:assembleRelease

APK="android/app/build/outputs/apk/release/app-release.apk"
if [[ ! -f "$APK" ]]; then
  echo "APK introuvable : $APK" >&2
  exit 1
fi
echo "APK prêt : $APK"
