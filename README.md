# ClickSound

Application Android hors ligne, en français, permettant de créer des catégories puis d’y associer des couples **photo + son** avec une légende facultative. Le code est écrit en TypeScript avec Expo SDK 58 / React Native 0.88 et Expo Router. Le projet produit un APK release signé sans passer par EAS.

## Fonctionnalités

- Écran « Catégories » : création avec image locale facultative (vignette par défaut sinon), liste, nombre d’éléments et suppression d’une catégorie après confirmation (bouton `×` ou appui long). L’appui long permet aussi de changer l’image. Les éléments et leurs fichiers sont supprimés avec la catégorie ; si un fichier résiste, la catégorie est restaurée.
- Écran de catégorie : grille virtualisée d’éléments, lecture audio en un seul exemplaire, ajout, modification de légende et suppression.
- Ajout en trois étapes : photo, son, légende. L’annulation ne laisse aucun fichier résiduel.
- Persistance locale : SQLite pour les métadonnées (schéma v2, migration automatique depuis v1), fichiers média et couvertures dans le stockage privé de l’application. Les données survivent au redémarrage et à la mise à jour.
- Fonctionnement hors ligne : aucun appel réseau dans le code applicatif et aucune permission `INTERNET` dans le manifeste release. Le manifeste debug conserve `INTERNET` uniquement pour Metro.
- Interface verrouillée en portrait, thème clair, textes centralisés dans `src/constants/texts.ts`.
- Permissions minimales : ni caméra, ni micro, ni localisation, ni contacts, ni accès au stockage partagé. La sélection des fichiers passe par le sélecteur de documents Android (SAF). Le manifeste release final ne conserve que des permissions normales, auto-accordées : `MODIFY_AUDIO_SETTINGS` (`expo-audio`), `ACCESS_NETWORK_STATE` (déclarée par `expo-image`/Media3, sans aucun appel réseau applicatif), `WAKE_LOCK` (Media3) et `com.clicksound.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (AndroidX). Aucune permission `INTERNET` ni permission dangereuse n’est demandée.

## Décisions prises au choix de l’agent

| Sujet | Décision | Raison |
| --- | --- | --- |
| Version d’Expo | SDK 58 (`expo ~58.1.0`) | Version installée et compatible avec React Native 0.88.1 / React 19.3.0. |
| Navigation | Expo Router avec `src/app/` | Navigation file-based imposée par le projet ; aucun écran hors `src/app/`. |
| Persistance | `expo-sqlite`, schéma versionné avec `PRAGMA user_version`, WAL, clés étrangères et transactions | Métadonnées fiables et évolutives, sans réseau. |
| Sélection des médias | `expo-document-picker` pour la photo **et** le son | Évite les permissions `READ_EXTERNAL_STORAGE`, caméra et micro. |
| Stockage des médias | `Document/clicksound-media/{photos,thumbnails,audio}` via `expo-file-system` | Dossier privé à l’application, donc aucune permission de stockage requise. |
| Photo | JPEG redimensionné à 1600 px maximum, qualité 0,82 ; vignette 320 px, qualité 0,7 | Compromis entre lisibilité, mémoire et place occupée. Le fichier original n’est pas conservé. |
| Audio | Copié tel quel, sans limite de durée ni de transcodage | Préserve la qualité et évite une dépendance native supplémentaire. Le format est validé à l’import avec un lecteur temporaire. |
| Lecture | Un seul `AudioPlayer` réutilisé, `replace()` + `seekTo(0)`, contrôle par numéro de génération | Garantit qu’un seul son joue à la fois et évite les fuites de lecteurs. Arrêt automatique quand l’application passe en arrière-plan. |
| Grille | `FlatList` virtualisée, 2 à 5 colonnes calculées autour de 140 px | Fluidité sur les appareils modestes et orientation portrait uniquement. |
| Thème | Palette claire dérivée du bleu de l’icône (`#1D4ED8`) | Cohérence visuelle entre l’icône et l’interface. |
| Build | Prebuild local + Gradle local, sans EAS | APK signé reproductible sur la machine, avec JDK et SDK Android locaux. |
| Signature | `android/keystore.properties`, fichier ignoré par Git, lu par un config plugin | Aucun secret dans le dépôt ni dans le code source. |
| Version minimale | Android 8 / API 26 via `expo-build-properties` | Choix retenu pour la compatibilité des API fichiers utilisées. Dans SDK 58, `android.minSdkVersion` dans `app.json` n’est plus la bonne clé : le plugin dédié est utilisé. |
| Pays | Français uniquement, aucune traduction | Périmètre demandé. |

## Hors périmètre (volontairement non implémenté)

Caméra, micro, plusieurs sons par élément, remplacement d’un média, réordonnancement, renommage de catégorie, pagination, export/import, synchronisation, code PIN, préchargement, paysage, multilingue et publication Play Store.

## Prérequis

- Node.js 22.13 ou supérieur (le projet a été validé avec Node 26).
- npm (le dépôt contient `package-lock.json`).
- JDK 17. Les scripts utilisent `CLICKSOUND_JAVA_HOME` pour ne pas modifier la configuration Java globale.
- SDK Android avec plateforme 37, build-tools 37.0.0 et `platform-tools` (`adb`).
- Pour tester sur appareil : USB ou WiFi ADB, ou émulateur Android.

Copier `.env.local.example` vers `.env.local`, puis adapter les chemins à votre machine :

```bash
cp .env.local.example .env.local
```

`.env.local` est ignoré par Git. Il définit notamment `CLICKSOUND_JAVA_HOME`, `ANDROID_HOME` et `ANDROID_SDK_ROOT`.

## Installation et vérifications

```bash
npm install
npx expo-doctor
npm run lint
npm run typecheck
npm test -- --runInBand
```

Les quatre vérifications doivent passer avant toute modification. `expo-doctor` contrôle notamment le schéma de `app.json`, les dépendances directes et les peer dependencies (dont `expo-asset`, requise par `expo-audio`). Les tests unitaires couvrent les fonctions pures du catalogue (création, doublons, ajout, suppression d’élément et de catégorie, légende, fichiers manquants/orphelins) et les utilitaires d’interface (colonnes, validations).

## Développement

```bash
npm start                 # Metro
npm run android           # build/debug local sur appareil ou émulateur
npm run prebuild:android  # régénère android/ depuis app.json et les plugins
```

`android/` et `ios/` sont générés (Continuous Native Generation) et ignorés par Git. Ne pas éditer ces dossiers à la main : modifier `app.json`, les plugins dans `plugins/` puis relancer `npm run prebuild:android -- --clean`. Avant un prebuild `--clean`, sauvegarder `android/keystore.properties` (le dossier `android/` est recréé), puis le restaurer.

Les modules natifs utilisés ne sont pas tous inclus dans Expo Go. Pour un test avec Metro, utiliser `npm run android` (development build local) plutôt que l’application Expo Go.

## Signature release

Le keystore ne doit jamais être placé dans le dépôt. Le script interactif suivant le crée hors du dépôt et écrit les propriétés locales dans `android/keystore.properties` (ignoré par Git) :

```bash
bash scripts/create-keystore.sh
```

Le script demande un chemin absolu, l’alias et les mots de passe. Il utilise RSA 2048 et une validité de 10 000 jours. **Sauvegarder le keystore et ses mots de passe hors de cette machine** : pour publier une mise à jour, il faut impérativement réutiliser la même clé.

Pour une nouvelle machine disposant déjà du keystore, écrire manuellement `android/keystore.properties` avec les quatre clés `storeFile`, `storePassword`, `keyAlias` et `keyPassword`, puis `chmod 600 android/keystore.properties`.

## Build, vérification et installation de l’APK

```bash
npm run build:release
bash scripts/verify-apk.sh
bash scripts/install-apk.sh
```

- `npm run build:release` lance `android/gradlew :app:assembleRelease` avec le JDK local, puis affiche le chemin de l’APK.
- APK : `android/app/build/outputs/apk/release/app-release.apk`.
- `scripts/verify-apk.sh` vérifie la signature avec `apksigner` et l’alignement avec `zipalign` (alignment 4 Ko).
- `scripts/install-apk.sh` installe l’APK sur l’appareil ou l’émulateur connecté. L’installation manuelle consistant à copier l’APK sur l’appareil et à l’ouvrir fonctionne également.

Pour vérifier le signer seul :

```bash
"$ANDROID_HOME/build-tools/37.0.0/apksigner" verify --print-certs \
  android/app/build/outputs/apk/release/app-release.apk
```

L’APK livré est copié dans `dist/ClickSound-1.0.0-release.apk` : **105 492 304 octets**, SHA-256 `93a0c1dc6843ed1b44cf8e2af9a3c8707ba54beece5136616dc2610d5bc15487`. Son certificat release a pour empreinte SHA-256 `5e1fff37e10c1e3b6d7141d810070615955f6dd423fb630b26d6d1b216d33e62` ; une installation précédente signée avec une autre clé doit être désinstallée avant d’utiliser cet APK.

## Vérification fonctionnelle recommandée sur appareil

1. Installer l’APK puis activer le mode avion : l’application doit s’ouvrir et fonctionner normalement.
2. Créer une catégorie avec et sans image : la vignette choisie doit apparaître sur la carte, sinon la vignette avec la première lettre est affichée.
3. Appuyer longuement sur une catégorie pour changer son image, puis vérifier que l’ancienne image n’est plus affichée.
4. Dans la catégorie, ajouter un élément avec une photo et un son lisible.
5. Appuyer sur une vignette : le son démarre ; appuyer sur une autre vignette : le premier son s’arrête.
6. Appuyer longuement sur une vignette : modifier la légende, puis supprimer l’élément et confirmer que ses fichiers sont supprimés.
7. Sur l’écran « Catégories », appuyer sur le `×` d’une catégorie : la confirmation doit annoncer la suppression des éléments, de l’image et des fichiers. Après validation, la catégorie, ses éléments et leurs fichiers disparaissent ; les autres catégories restent intactes.
8. Forcer l’arrêt de l’application puis la relancer : catégories, éléments et légendes restants doivent toujours être présents.
9. Dans les paramètres Android de l’application, vérifier l’absence de permissions caméra, micro, stockage et réseau.

## Structure du code

```text
src/app/                  Écrans Expo Router (_layout, index, category/[id])
src/components/           Assistant d’ajout, cellule de grille, modale de saisie
src/constants/            Textes français, palette et constantes de mise en page
src/services/             SQLite, catalogue pur, sélecteur, fichiers média, contrôle audio
src/types/                Modèles TypeScript
plugins/                  Config plugins : signature release et permissions minimales
scripts/                  Génération d’icônes, keystore, build, vérification, installation
assets/source/            SVG source de l’icône (histogramme audio)
__tests__/                Tests Jest
```

L’icône est générée depuis `assets/source/audio-lines-glass.svg` avec `npm run icon` (resvg). Le SVG source utilise `currentColor`, des masques et des dégradés d’opacité ; le script remplace uniquement la couleur et la fenêtre de dessin.

## Dépannage

- **Gradle échoue avec `Java heap space` pendant `createBundleReleaseJsAndAssets`** : `npm run build:release` sort temporairement `desktop/.wine` du dépôt. Ce prefix contient un lien `dosdevices/z: -> /` que le plugin React Native suivait en parcourant les sources JS/TS depuis la racine. Pour une machine disposant de peu de mémoire, réduire la heap avec `CLICKSOUND_GRADLE_JVM_ARGS` ; pour une machine très chargée, l’augmenter :

  ```bash
  CLICKSOUND_GRADLE_JVM_ARGS="-Xmx6144m -XX:MaxMetaspaceSize=1536m" npm run build:release
  ```

- **Gradle ne trouve pas Java** : vérifier `CLICKSOUND_JAVA_HOME` dans `.env.local` et `java -version`. Le build n’utilise jamais le Java système global.
- **`minSdk: 24` dans les logs** : la configuration SDK 58 doit passer par `expo-build-properties` (voir `app.json`), puis relancer un prebuild `--clean`. La valeur est vérifiée dans `android/gradle.properties`.
- **Metro échoue sur l’appareil** : le manifeste release n’a pas `INTERNET` par conception ; utiliser la variante debug via `npm run android` pour le développement.
- **Conflit de dépendances npm** : `react-dom` est épinglé à `19.3.0` pour correspondre à React 19.3.0.
- **Doctor signale `@expo/config-plugins`** : les plugins locaux importent `expo/config-plugins` (sous-export d’`expo`) et le paquet `@expo/config-plugins` ne doit pas être installé directement.
- **Aucun appareil détecté** : brancher l’appareil, autoriser le débogage USB puis vérifier `$ANDROID_HOME/platform-tools/adb devices`.
- **Signature invalide après mise à jour** : le keystore utilisé n’est pas le même que celui de la version installée. Désinstaller l’application ou récupérer l’ancienne clé.
