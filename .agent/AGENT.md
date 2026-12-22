# Suivi agent ClickSound

## Étape en cours

**1 — Vérification de l'environnement** (bloquée : JDK 17 absent).

Les étapes 2 à 11 n'ont pas commencé.

## Constat (2026-11-29)

- `java -version` : OpenJDK **25.0.5** (`/usr/bin/java`). `JAVA_HOME` pointe vers Java **8** (`/usr/lib64/jvm/java-1.8.0-openjdk-1.8.0`). JDK installés : 8 et 25 uniquement. **JDK 17 absent** (paquet `java-17-openjdk-devel` disponible via zypper, non installé). En attente de confirmation avant installation.
- `node -v` : **v26.12.0**, npm **11.20.0**.
- `ANDROID_HOME` / `ANDROID_SDK_ROOT` : non définis. SDK présent dans `/home/toavina/Android/Sdk` (platforms `android-37.0`, build-tools `36.0.0`, system-images `android-37.0/google_apis_playstore/x86_64`, emulator, platform-tools). Pas de `cmdline-tools`.
- `adb devices` : aucun appareil ni émulateur connecté.
- Icône source : `icon.svg` à la racine (pas encore `assets/source/audio-lines-glass.svg`).
- Pas de dépôt Git. Projet non initialisé (pas de `gradlew`).

## Décisions

Aucune pour l'instant (choix Expo vs CLI après le JDK).
