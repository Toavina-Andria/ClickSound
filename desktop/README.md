# ClickSound — application Windows x64

ClickSound est une application de bureau **100 % locale** : elle affiche des catégories de photos et joue un son par photo. Aucun compte, aucun réseau, aucune mise à jour automatique et aucune donnée envoyée sur un serveur. L'interface est **en français uniquement**.

L'application Android existante du dépôt n'est pas modifiée : tout le code Windows se trouve dans `desktop/`.

## 1. Prérequis et environnement

### Pour développer

- Node.js `>= 22.12.0` et `< 28` — la version utilisée est **v26.12.0** (`desktop/.nvmrc` contient `26`).
- npm **11.20.0** (fourni avec Node 26).
- Windows 10/11 x64 pour exécuter l'application, ou Linux/macOS + Wine pour générer les livrables Windows.

La machine de build utilisée pour cette livraison est :

| Élément | Version relevée |
| --- | --- |
| Système | Linux 7.3.1-1-default, x86_64 (openSUSE Tumbleweed) |
| Node.js | v26.12.0 |
| npm | 11.20.0 |
| Wine | wine-11.21 |
| Accès réseau | registre npm accessible au moment du build |

Le script `scripts/build-windows.ts` détecte `process.platform` : il lance electron-builder directement sous Windows et configure automatiquement un prefix Wine **local** sous Linux/macOS. Aucun réglage global de la machine n'est modifié.

### Choix de l'environnement de build

Deux options avaient été proposées avant l'implémentation :

1. **Wine local** — retenu par l'utilisateur. Les artefacts sont produits sur cette machine, sans compte cloud. Limite : Wine ne reproduit pas parfaitement le sous-système graphique Windows ; l'installateur NSIS échoue par exemple sur un stub PowerShell de Wine.
2. **GitHub Actions `windows-latest`** — non retenu. Donnerait un test d'installation sur un vrai Windows, mais exige un dépôt distant et un runner hébergé.

## 2. Installation des dépendances et commandes

```bash
cd desktop
npm install
npm run check          # typecheck strict + ESLint + Jest
npm run icons          # régénère build/icon.ico depuis assets/source/audio-lines-glass.svg
npm run build:dir      # dossier Windows décompressé : release/win-unpacked/
npm run dist           # installateur NSIS + version portable
npm run checksums      # release/SHA256SUMS.txt
```

Commandes utiles complémentaires :

```bash
npm run dev            # fenêtre Electron en développement
npm run typecheck      # tsc --noEmit (configurations node et web)
npm run lint           # eslint . --max-warnings 0
npm test               # 25 tests unitaires des services
npm run audit          # audit des dépendances de production
npm run prepare:win32  # télécharge le binaire sharp Windows x64 si nécessaire
```

Le dossier `.wine/`, `build/native/`, `node_modules/`, `out/` et `release/` sont ignorés par Git.

## 3. Utilisation

- **Accueil** : grille de catégories avec image ou vignette par défaut. Le bouton `+` crée une catégorie (1 à 60 caractères, sans doublon) et permet de choisir une image locale (JPEG, PNG, WebP). Chaque carte possède un bouton `×` pour supprimer la catégorie après confirmation ; le clic droit, `ContextMenu` ou `Maj+F10` ouvre un menu permettant de changer l'image ou de supprimer la catégorie.
- **Ajout d'un élément** : `+` dans une catégorie, puis deux boîtes de dialogue natives (photo, son), une vérification de lisibilité audio, une légende facultative (200 caractères maximum) et `Ajouter`.
- **Lecture** : un clic sur une tuile joue son son ; un nouveau clic relance le son ; cliquer une autre tuile coupe immédiatement le son précédent. La tuile active est surlignée pendant la lecture uniquement.
- **Menu contextuel** : clic droit, touche `ContextMenu` ou `Maj+F10` sur une tuile. Il permet de modifier la légende ou de supprimer l'élément après confirmation.
- **Clavier** : `Tab`/`Maj+Tab` pour naviguer, `Entrée`/`Espace` pour activer, `Échap` pour fermer une boîte ou revenir à l'accueil.
- **Grille** : colonnes adaptatives (cellule cible de 168 px, 6 colonnes maximum) recalculées au redimensionnement.

Formats photo : JPEG, PNG, WebP. Formats audio : MP3, M4A, AAC, WAV, OGG/OGA, Opus, FLAC. Un fichier audio est refusé à l'import si le moteur Chromium ne sait pas le lire (délai de vérification porté à 15 s pour les gros fichiers). Il n'y a ni limite de durée ni limite de taille pour le son.

## 4. Architecture

```
desktop/
├── src/
│   ├── main/           # cycle de vie Electron, stockage, médias, protocole, IPC, journal
│   ├── preload/        # pont contextBridge typé, aucun objet Electron brut exposé
│   ├── renderer/       # interface vanilla TypeScript, lecteur audio,CSS
│   ├── shared/         # contrat IPC, types, erreurs, validation, textes, mise en page
│   └── test-support/   # helpers de test
├── scripts/            # icône, build Windows, binaire sharp Windows, sommes SHA-256
├── tests/              # 4 suites Jest : stockage, médias, validation, protocole
├── electron-builder.yml
├── electron.vite.config.ts
└── tsconfig*.json
```

- `src/shared/ipc.ts` définit l'unique liste de canaux ; `src/shared/types.ts` définit l'API exposée au renderer.
- `Stockage` gère `catalogue.json` (schéma version 1) et les quatre sous-dossiers de `media/`.
- `ServiceMedia` prépare les fichiers dans `media/.brouillons`, puis `Stockage` les déplace dans la structure finale après validation.
- `protocol.ts` sert les médias via `clicksound-media://media/...`, avec confinement et prise en charge de `Range`.
- Le renderer ne connaît que `window.clickSound` ; il n'a ni Node, ni accès `file://` arbitraire.

### Données locales

Emplacement : `%APPDATA%\ClickSound` (dans le prefix Wine de test : `.wine/drive_c/users/<utilisateur>/AppData/Roaming/ClickSound`).

```
ClickSound/
├── catalogue.json          # catégories, éléments, légendes, chemins relatifs, dates
├── erreurs.log             # journal local, rotation à 1 MiB (2 anciens fichiers conservés)
└── media/
    ├── photos/             # photos JPEG redimensionnées
    ├── vignettes/          # vignettes carrées JPEG pour la grille
    ├── audios/             # fichiers audio copiés tels quels
    └── .brouillons/        # fichiers temporaires, supprimés à l'annulation
```

Les écritures passent par un fichier temporaire puis un renommage atomique. Un brouillon incomplet ne laisse aucun fichier final ; une suppression efface la fiche **et** ses trois fichiers, avec restauration de la fiche si l'effacement échoue. L'image de catégorie est réduite à 320 px, stockée avec les vignettes et remplacée sans orphelin. Supprimer une catégorie efface en une seule écriture la catégorie et toutes ses fiches, puis les fichiers correspondants, image comprise ; l'état est restauré si un fichier ne peut pas être effacé. Le schéma JSON est passé en version 2 (migration automatique des catalogues v1). Les fichiers manquants sont détectés à la lecture et affichés en état dégradé au lieu de provoquer un plantage.

La désinstallation **ne supprime pas** ce dossier. Les mises à jour conservent le même `appId` (`com.clicksound.app`) et les mêmes données.

## 5. Décisions techniques (points « au choix de l'agent »)

| Sujet | Décision et justification |
| --- | --- |
| Thème | Thème clair permanent, palette dérivée du bleu de l'icône (`#4A71E0`), texte sombre sur fond clair pour le contraste WCAG AA. Suivre le thème Windows n'était pas nécessaire à la fonctionnalité. |
| Icône | `currentColor` remplacé par `#4A71E0`, fond clair arrondi en dégradé. Géométrie des cinq barres préservée ; `.ico` à 7 entrées PNG (16, 24, 32, 48, 64, 128, 256 px), dont l'entrée 256 au format PNG. Script reproductible `scripts/generate-icons.ts` avec vérification automatique des barres. |
| Métadonnées | JSON versionné plutôt que SQLite : aucun module natif supplémentaire, schéma simple, écritures atomiques par renommage, migration minimale testée. |
| Photos | Côté main process avec `sharp` : rotation EXIF, 1600 px maximum pour le côté long, JPEG qualité 82 (`mozjpeg`) ; vignette carrée 320 px, qualité 70. Valeurs choisies pour un bon compromis lisibilité/taille. Limite de sécurité : 80 millions de pixels en entrée. |
| Journaux | `erreurs.log` local avec rotation simple à 1 MiB et conservation de deux anciens fichiers. Léger, sans dépendance. |
| Grille | Cellule cible 168 px, 6 colonnes maximum, `ResizeObserver`. Évite des vignettes trop petites sur grand écran. |
| Audio | Un seul `HTMLAudioElement` réutilisé ; validation à l'import par le même moteur Chromium via l'URL du protocole privé. Aucune durée maximale. |
| Taille/position de la fenêtre | Non persistées : valeur par défaut 1120 × 740, minimum 420 × 320. Cela évite un état fantôme sur écran multiple et une écriture supplémentaire ; point laissé au choix de l'agent. |
| Interface | TypeScript vanilla dans le renderer : suffisant pour cette grille, sans framework ni runtime supplémentaire dans le paquet final. |
| Build | `electron-vite` 6 + `electron-builder` 26 + Vite 8 + TypeScript 5.9.3 + Electron 45.5.0. Versions vérifiées dans la documentation actuelle au moment de l'implémentation. |
| Module natif sharp | Cross-compilation depuis Linux : npm ignore les paquets `@img` `win32` (champ `os`) et electron-builder les retire lors du pruning. Le binaire Windows x64 est donc téléchargé par `npm pack` dans `build/native/` (ignoré par Git), puis recopié dans `node_modules/@img/sharp-win32-x64` par `scripts/prepare-win32-native.ts` avant chaque build. Il figure ainsi dans le manifeste de l'asar **et** est dépaqueté par `asarUnpack` : sans l'entrée dans le manifeste, Electron ne résout pas le module depuis le main process et affiche « Could not load the "sharp" module using the win32-x64 runtime ». `sharp` est en plus chargé paresseusement au premier import de photo : un module natif absent n'empêche plus l'ouverture de l'application. Les alternatives WASM ont été écartées : support Node qualifié d'expérimental par jSquash et gestion EXIF moins fiable. |
| NSIS | `oneClick: true`, `perMachine: false`, `deleteAppDataOnUninstall: false`, raccourcis Bureau et menu Démarrer, exécution après installation. Aucun droit administrateur requis. |
| Mises à jour | Aucune : `publish: null`, aucun `autoUpdater`, aucune URL distante. La mise à jour est manuelle par remplacement de l'installation. |

## 6. Sécurité — liste de contrôle

- [x] `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
- [x] Preload typé minimal via `contextBridge` ; `ipcRenderer` n'est jamais exposé.
- [x] Toutes les entrées IPC validées : types, longueurs, UUID, existence des catégories/éléments, chemins confinés au dossier de médias (aucune traversée `..`).
- [x] Aucun `file://` arbitraire : médias servis par `clicksound-media://media/...`, hôte fixé à `media`, `Range` prise en charge, réponses 403/404/416 contrôlées.
- [x] CSP stricte injectée en production : pas d'origine distante, pas de `unsafe-eval`, `font-src`/`frame-src`/`worker-src`/`object-src` à `none`, `base-uri`/`form-action` à `none`.
- [x] Défense en profondeur en release : `webRequest.onBeforeRequest` annule tout `http:`, `https:`, `ws:`, `wss:`.
- [x] Navigations externes et nouvelles fenêtres refusées ; toutes les demandes de permission refusées ; DevTools fermés en release.
- [x] Instance unique, arrêt des redirections détectées dans le journal local.
- [x] Bundle de production contrôlé : aucune chaîne `localhost`, `vite`, `ws://` ni `import.meta.env` résiduelle dans `out/`.
- [x] `npm audit --omit=dev` : **0 vulnérabilité**. L'audit complet signale 23 vulnérabilités **modérées**, toutes dans des dépendances de développement (aucune dans le paquet distribué, aucune de niveau élevé).
- [x] Aucun secret, certificat ou mot de passe dans le code source (voir section suivante).

## 7. Signature de code, SmartScreen et vérification

**Aucun certificat Authenticode n'était disponible pour cette livraison.** Les deux exécutables sont donc **non signés**. electron-builder l'indique explicitement dans les logs (`no code signing certificate configured, signing is skipped`).

Comportement attendu sur Windows :

- SmartScreen peut afficher « Windows a protégé votre PC » ; cliquer sur **Informations complémentaires**, puis **Exécuter quand même**.
- Certains antivirus peuvent mettre l'exécutable en quarantaine. Ajouter une exception uniquement si le fichier provient de cette livraison et que sa somme SHA-256 correspond à `SHA256SUMS.txt`.
- Un certificat **OV** réduit l'avertissement mais ne le supprime pas immédiatement ; un certificat **EV** (ou Azure Trusted Signing) le supprime généralement dès la première installation.

Configuration sans secret dans le dépôt (à faire uniquement si un certificat est disponible) :

```bash
# Exemple avec un fichier local ignoré par Git
export WIN_CSC_LINK="./certificat.pfx"
export WIN_CSC_KEY_PASSWORD="..."   # jamais commité
npm run dist
```

electron-builder lit `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD` (ou `CSC_LINK` / `CSC_KEY_PASSWORD`), ainsi que `win.azureSignOptions` pour un service managé. Le fichier local et les variables d'environnement ne doivent jamais être écrits dans le code ni dans le README — seuls leurs noms sont documentés ici. Pour rendre l'absence de signature bloquante, ajouter `forceCodeSigning: true` à la configuration.

Vérification sur une machine Windows avec le SDK Windows installé :

```powershell
signtool verify /pa /v ClickSound-1.0.0-Setup-x64.exe
signtool verify /pa /v ClickSound-1.0.0-Portable-x64.exe
```

## 8. Installation, désinstallation et données

- **Installateur** : double-cliquer `ClickSound-1.0.0-Setup-x64.exe`. Le programme s'installe par utilisateur, sans élévation, et crée un raccourci Bureau et un raccourci menu Démarrer.
- **Portable** : double-cliquer `ClickSound-1.0.0-Portable-x64.exe`. Aucune installation n'est nécessaire.
- **Désinstallation** : utiliser le raccourci/services de Windows ou `Uninstall ClickSound.exe`. Le dossier `%APPDATA%\ClickSound` est conservé volontairement (`deleteAppDataOnUninstall: false`).
- **Montée de version** : modifier uniquement `version` dans `desktop/package.json`, puis relancer `npm run dist` et `npm run checksums`. Conserver `appId: com.clicksound.app` pour que l'installation par-dessus une version existante garde les données.

## 9. Livrables, tailles et sommes de contrôle

| Fichier | Taille | Rôle |
| --- | --- | --- |
| `release/ClickSound-1.0.0-Setup-x64.exe` | 128 200 596 octets (~122 MiB) | Installateur NSIS par utilisateur |
| `release/ClickSound-1.0.0-Portable-x64.exe` | 116 462 348 octets (~111 MiB) | Version portable |
| `release/SHA256SUMS.txt` | 197 octets | Sommes SHA-256 des deux `.exe` |
| `release/win-unpacked/ClickSound.exe` | 250 417 152 octets (~239 MiB) | Application x64 décompressée (test `build:dir`) |

Sommes SHA-256 :

```
6b1634e7e3a539cdaa41cb617ee4ffdc9ac68356ba11929fd63a6ae4ee9c53f0  ClickSound-1.0.0-Setup-x64.exe
a2669124ea7a00006fc779fe596e1e4c7458edd716b5560a04a719abcb17dca9  ClickSound-1.0.0-Portable-x64.exe
```

Vérification sous PowerShell :

```powershell
Get-FileHash ClickSound-1.0.0-Setup-x64.exe -Algorithm SHA256
Get-Content SHA256SUMS.txt
```

Les en-têtes des deux installateurs sont des NSIS `PE32` 32 bits : c'est le stub de l'installateur, attendu. L'application embarquée, elle, est bien `PE32+ ... x86-64` (vérifié dans `release/win-unpacked` et dans l'archive `app-64.7z` extraite de l'installateur).

### Démarrage

Procédure de mesure : `wineserver -k`, puis chronométrer `wine release/win-unpacked/ClickSound.exe <script Electron-en-mode-Node>` avec `ELECTRON_RUN_AS_NODE=1`.

- Démarrage à froid du runtime Electron sous Wine : **2 246 ms**.
- Démarrage à tiède du même runtime : **1 551 ms**.

Il s'agit d'un **proxy** du démarrage, pas d'une mesure du temps d'affichage de la fenêtre. La fenêtre `ClickSound` est bien détectée sous Wine (`wmctrl -l`) après correction du chargement de `sharp`, mais la mesure du démarrage UI complet reste à faire sur une machine Windows 10/11 physique ou une VM.

## 10. Vérifications effectuées et limites

### Effectué

- `npm run check` : typecheck strict, ESLint sans avertissement, **4 suites / 25 tests** réussis.
- `npm run build`, `npm run build:dir`, `npm run dist` et `npm run checksums` réussis.
- Icône vérifiée : 7 entrées PNG distinctes, cinq groupes de barres bleues visibles à 256 px.
- Paquet final contrôlé : uniquement les binaires natifs `win32-x64` de sharp ; aucun binaire Linux, macOS, FreeBSD ou ARM présent.
- Module natif embarqué testé **sous Wine** via Electron en mode Node : `SHARP_OK 24x16 272 bytes` — `sharp` se charge donc bien avec ses DLL et dépendances.
- **Ouverture de l'application vérifiée sous Wine** (`wine release/win-unpacked/ClickSound.exe`) : la fenêtre `ClickSound` apparaît dans `wmctrl -l` et aucune boîte « A JavaScript error occurred in the main process » ne subsiste. Le binaire Windows de `sharp` est présent dans le manifeste de l'asar et dans `app.asar.unpacked`. Le build reconstruit avec les couvertures de catégorie a été revérifié de la même manière (`GUI OK`).
- **Lecture audio vérifiée sous Wine** via le protocole `clicksound-media` et la CSP de production : FLAC, M4A/AAC, OGG et WAV chargent tous leur métadonnée avec succès, y compris depuis le chemin `.brouillons/audios/...` utilisé pendant l'ajout. Correction associée : les URL de brouillon pointaient auparavant vers `media/audios/...` (dossier final) et produisaient un 404, donc « Ce fichier audio est illisible » pour **tous** les formats.
- Payload de l'installateur extrait avec 7-Zip : `ClickSound.exe` est bien `PE32+ executable for MS Windows 10.00 (GUI), x86-64`.
- Audit de production à 0 vulnérabilité ; aucune dépendance au serveur de développement dans le bundle release.

### Non vérifié ici

- **Aucune installation graphique sur une vraie machine Windows 10/11** n'a été effectuée : seul le build local sous Wine est disponible. Le lancement de l'installateur NSIS sous Wine échoue sur un stub PowerShell (`powershell.exe wmain stub`), ce qui est une limitation de Wine et non une preuve de défaut de l'installateur.
- L'interaction avec la fenêtre (clics, lecture audio réelle), le glisser-défilement avec plusieurs centaines d'éléments et le test « carte réseau désactivée » n'ont pas pu être reproduits dans cet environnement : seul le titre de la fenêtre est observable sous Wine/Xwayland. Le code contient les contrôles correspondants (CSP, blocage réseau, protocole local, colonnes adaptatives), mais leur validation finale doit être faite sur Windows.
- Le test de mise à jour par-dessus une installation existante et le test de désinstallation avec conservation des données n'ont pas été exécutés sur Windows. La configuration est en place et le comportement de conservation est documenté ci-dessus.
- L'icône n'a pas pu être inspectée visuellement dans l'Explorateur Windows ; seul le rendu du fichier `.ico` a été vérifié programmatiquement.

## 11. Dépannage

| Symptôme | Piste |
| --- | --- |
| `npm install` affiche des avertissements « install scripts not yet covered by allowScripts » (npm 11) | Examiner avec `npm install-scripts ls`, puis autoriser les scripts attendus (`electron`, `esbuild`, `@parcel/watcher`) ou lancer `npm rebuild`. Les scripts de build ont fonctionné avec la configuration utilisée. |
| Erreur « binaire sharp Windows introuvable » | Lancer `npm run prepare:win32` ; vérifier que `tar` est disponible (présent dans Windows 10/11 et dans la plupart des distributions Linux) et que le réseau permet d'accéder au registre npm. |
| « A JavaScript error occurred in the main process » / « Could not load the "sharp" module using the win32-x64 runtime » | Le paquet natif était absent du manifeste de l'asar (copié seulement dans `app.asar.unpacked`). Relancer `npm run dist` avec la configuration actuelle : `scripts/prepare-win32-native.ts` recopie le binaire dans `node_modules` avant le build, et `asarUnpack` le dépaquette. Vérifier avec `npx asar list release/win-unpacked/resources/app.asar \| grep sharp-win32-x64`. |
| Wine ne démarre pas | Lancer une fois `wineboot --init` avec `WINEPREFIX="$PWD/.wine"`, puis `wineserver -k` pour repartir d'un prefix propre. Le prefix est local au projet. |
| L'installateur NSIS échoue sous Wine | Limite connue (PowerShell stub). Tester sur Windows ou avec un workflow `windows-latest` ; ne pas modifier l'installateur pour contourner Wine. |
| SmartScreen / antivirus bloque le `.exe` | Exécutable non signé : voir section 7. Vérifier d'abord la somme SHA-256. |
| « Ce fichier audio est illisible » | Avec une version antérieure à ce correctif, tous les formats étaient refusés (URL de brouillon erronée) : utiliser le dernier `.exe`. Sinon, réessayer avec MP3, M4A, AAC, WAV, OGG/OGA, Opus ou FLAC non corrompu. Le contrôle est fait à l'import avec le moteur Chromium intégré (15 s maximum). |
| « Cette image est illisible ou n'est pas dans un format pris en charge » | Utiliser JPEG, PNG ou WebP valide ; les autres formats (dont HEIC) sont refusés. |
| Données ou journal introuvables | Regarder `%APPDATA%\ClickSound` ; en cas d'erreur d'écriture, consulter `erreurs.log` (et ses rotations `.1`, `.2`). |

## 12. Périmètre hors objectif

Conformément au cahier des charges : pas de webcam, micro, plusieurs sons par photo, remplacement de photo/son, réordonnancement, renommage de catégorie, pagination, glisser-déposer, export/import/sauvegarde, synchronisation, code PIN, contenu préchargé, mise à jour automatique, Microsoft Store, macOS, Linux, Windows ARM64 ni multilingue.
