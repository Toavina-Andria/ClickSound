#!/usr/bin/env bash
# Crée le keystore HORS du dépôt, puis écrit android/keystore.properties (ignoré par Git).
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

read -r -p "Chemin ABSOLU du keystore (hors du dépôt, ex. $HOME/.android/clicksound.jks) : " STORE_FILE
read -r -p "Alias de la clé [clicksound] : " KEY_ALIAS
KEY_ALIAS="${KEY_ALIAS:-clicksound}"
read -r -s -p "Mot de passe du keystore : " STORE_PASSWORD
echo
read -r -s -p "Mot de passe de la clé (Entrée = identique) : " KEY_PASSWORD
echo
KEY_PASSWORD="${KEY_PASSWORD:-$STORE_PASSWORD}"

if [[ "$STORE_FILE" != /* ]]; then
  echo "Le chemin du keystore doit être absolu." >&2
  exit 1
fi
if [[ -f "$STORE_FILE" ]]; then
  echo "Un keystore existe déjà à cet emplacement. Abandon." >&2
  exit 1
fi
mkdir -p "$(dirname "$STORE_FILE")"

keytool -genkeypair -v \
  -keystore "$STORE_FILE" \
  -alias "$KEY_ALIAS" \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -storepass "$STORE_PASSWORD" -keypass "$KEY_PASSWORD"

mkdir -p android
cat > android/keystore.properties <<EOF
storeFile=$STORE_FILE
storePassword=$STORE_PASSWORD
keyAlias=$KEY_ALIAS
keyPassword=$KEY_PASSWORD
EOF
chmod 600 android/keystore.properties

echo "Keystore créé : $STORE_FILE"
echo "Propriétés locales écrites dans android/keystore.properties (ignoré par Git)."
echo "IMPORTANT : sauvegardez le keystore et ses mots de passe hors de cette machine."
