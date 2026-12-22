# Prompt de développement : ClickSound (application Windows .exe, TypeScript)

## 0. Rôle et règles de travail

Tu es un ingénieur senior (TypeScript, Electron, Windows desktop). Tu développes de bout en bout l'application **ClickSound**, de la création du projet jusqu'à un **installateur Windows (.exe)** fonctionnel, ainsi qu'une version portable.

Règles :
1. **Aucune présomption silencieuse.** Si un point qui change le comportement visible de l'application n'est pas spécifié ici et n'est pas marqué « au choix de l'agent », pose la question avant d'implémenter.
2. Pour tout point marqué **« au choix de l'agent »**, tu décides, puis tu consignes la décision et sa justification dans le README (section « Décisions techniques »).
3. **Vérifie la documentation actuelle** de chaque outil et bibliothèque avant de l'utiliser (API, compatibilité de version avec la version d'Electron retenue). N'utilise aucune bibliothèque dépréciée ou non maintenue. Ne te fie pas à ta mémoire pour les noms d'API.
4. Travaille par étapes dans l'ordre de la section 10. À la fin de chaque étape : exécute la vérification indiquée, corrige, puis résume en quelques lignes avant de passer à la suivante.
5. Ne modifie jamais la configuration **globale** de la machine : toute configuration reste locale au projet.

---

## 1. Objectif

Application de bureau **Windows**, **100 % hors ligne**, qui affiche une grille de photos organisées par catégories. Un **clic sur une photo joue le son qui lui est associé**. L'utilisateur peut ajouter et supprimer des éléments (photo + son + légende optionnelle) et modifier la légende.

- Nom de l'application : **ClickSound**
- Identifiant d'application (`appId`) : `com.clicksound.app` (valeur par défaut, à définir en un seul endroit de la configuration)
- Langue de l'interface : **français** uniquement (aucune bibliothèque d'internationalisation requise, textes centralisés dans un fichier de constantes)
- Public : adolescents et adultes, sans contrainte d'accessibilité particulière. Interface lisible et simple.
- Systèmes cibles : **Windows 10 et Windows 11, 64 bits (x64)**. Vérifie que la version d'Electron retenue prend toujours en charge ces versions et documente-le.

## 2. Contraintes techniques

- **Tout le code est en TypeScript en mode `strict`** : processus principal (main), script de préchargement (preload) et interface (renderer). `"strict": true`, pas de `any` implicite, `tsc --noEmit` sans erreur pour chaque projet TypeScript. Pas de `// @ts-ignore` sans justification commentée. **Aucun code Rust, C++ ou autre langage applicatif à écrire.**
- **Electron** est le socle imposé (il permet un développement 100 % TypeScript). L'outil de build et le bundler (electron-vite, Electron Forge + Vite, ou équivalent) sont **au choix de l'agent**. Le framework d'interface (React, Vue, Svelte ou TypeScript sans framework) est **au choix de l'agent**, avec une préférence pour la simplicité.
- **Aucune dépendance réseau à l'exécution** : pas d'appel HTTP, pas de CDN, pas de police ou ressource distante, pas de télémétrie, pas de mise à jour automatique, pas de service cloud. Le build peut télécharger les binaires d'Electron, mais **aucun compte cloud n'est exigé**.
- Version de **Node.js** : version LTS active compatible avec la chaîne d'outils retenue, fixée dans `package.json` (`engines`) et `.nvmrc`.
- Gestionnaire de paquets : npm, sauf justification.
- **Modules natifs** (par exemple `sharp`, `better-sqlite3`) : n'en utilise que s'ils apportent un gain net, car ils compliquent l'empaquetage (reconstruction pour la version d'Electron, `asarUnpack`) et la compilation croisée. Documente le choix.
- Les tests se feront sur la machine de développement en mode développement, puis sur l'installateur final.

## 3. Fonctionnalités

### 3.1 Structure de navigation
- **Écran d'accueil : liste des catégories.** Un bouton d'ajout permet de créer une catégorie (saisie d'un nom, non vide, longueur raisonnable, doublons refusés avec message).
- **Écran de catégorie : grille des éléments** de cette catégorie, avec un bouton d'ajout d'élément et un bouton de retour à l'accueil.
- Les catégories ne contiennent que des éléments (photo + son). Il n'y a **pas de pagination** et pas de sous-catégories.
- Navigation cohérente : touche `Échap` ou bouton retour de l'interface depuis une catégorie vers l'accueil.
- **L'application démarre vide**, avec des états vides explicites en français qui indiquent quoi faire (« Aucune catégorie. Cliquez sur + pour en créer une. »). Aucun contenu préchargé.

### 3.2 Éléments
Un élément = **1 photo + 1 son** (strictement un son par photo) + **légende texte optionnelle**.

Ajout d'un élément (dans une catégorie), enchaînement :
1. Choix de la **photo depuis un fichier du disque** (boîte de dialogue native Windows, filtre sur les formats d'image courants). Pas de webcam.
2. Choix du **son depuis un fichier existant** (boîte de dialogue native, filtre sur les formats audio courants). Pas d'enregistrement micro.
3. Saisie facultative d'une **légende**, avec un aperçu de la photo.
4. Validation : l'élément apparaît dans la grille. Annulation possible à chaque étape sans état résiduel (aucun fichier orphelin).

Modification : la **légende est modifiable après coup**. Rien d'autre n'est modifiable (pas de remplacement de photo ou de son, pas de réordonnancement).

Suppression : suppression d'un élément avec **boîte de confirmation simple** (« Supprimer cet élément ? » / Annuler / Supprimer). La suppression retire l'entrée **et** les fichiers associés du stockage.

Accès aux actions modifier/supprimer : **clic droit** sur un élément ouvre un menu contextuel (Modifier la légende, Supprimer). Un **clic gauche** joue le son. Aucune protection par code : le mode édition n'est pas verrouillé.

### 3.3 Lecture du son
- **Clic gauche sur une photo = lecture du son associé.**
- **Un seul son à la fois** : démarrer un son arrête immédiatement celui en cours.
- **Clic pendant la lecture du même élément = relance depuis le début.**
- **Retour visuel : surbrillance de l'élément pendant toute la durée de la lecture**, retirée à la fin du son ou à son arrêt (y compris en cas d'erreur de lecture).
- Libération correcte des ressources audio (pas de fuite, pas d'élément audio créé à chaque clic sans libération).
- Latence perçue minimale : précharge ou réutilise le lecteur de façon appropriée, en documentant l'approche.
- Fichier son manquant ou illisible : message d'erreur en français, l'application ne plante pas.
- **Accessibilité clavier minimale** : chaque élément de la grille est atteignable à la tabulation, `Entrée` ou `Espace` joue le son, la touche Menu ou `Maj+F10` ouvre le menu contextuel, focus visible.

### 3.4 Grille
- **Colonnes adaptatives** : le nombre de colonnes est calculé à partir de la largeur de la fenêtre et d'une largeur de cellule cible (au choix de l'agent), et recalculé à chaque redimensionnement.
- **Vignettes arrondies**, ratio constant, légende affichée sous la photo lorsqu'elle existe (troncature propre sur 2 lignes).
- **Aucun nombre d'éléments maximal n'est fixé** : l'application doit rester fluide avec un grand nombre d'éléments (virtualisation de la liste ou chargement différé des images, vignettes légères, pas de décodage d'images pleine résolution dans la grille, clés stables).

### 3.5 Fenêtre, thème et style
- **Fenêtre redimensionnable** avec une taille minimale raisonnable. Le verrouillage en portrait ne s'applique pas au bureau. Mémorisation de la taille et de la position de la fenêtre : au choix de l'agent.
- **Une seule instance** de l'application à la fois (verrou d'instance unique : relancer l'application remet la fenêtre existante au premier plan).
- **Pas de barre de menus** par défaut d'Electron en release.
- **Pas d'écran de démarrage personnalisé** : la fenêtre s'affiche quand elle est prête (`ready-to-show`), avec une couleur de fond définie pour éviter tout flash blanc.
- Thème clair/sombre **au choix de l'agent** (suivre le thème Windows est acceptable). Contraste texte/fond conforme WCAG AA.
- Palette cohérente, dérivée de l'icône fournie (section 7) si possible.

## 4. Données et stockage (local uniquement)

- **Tout est stocké sur l'ordinateur**, dans le dossier de données utilisateur de l'application (`app.getPath('userData')`, soit `%APPDATA%\ClickSound`). Pas de sauvegarde, d'export/import ni de synchronisation.
- À l'ajout, **copie les fichiers choisis** vers un sous-dossier interne de ce répertoire et ne conserve que des chemins relatifs à celui-ci (ne dépend pas de l'emplacement d'origine des fichiers).
- **Photos : redimensionnement et compression automatiques à l'import**, réalisés côté main process. Dimensions maximales et qualité JPEG **au choix de l'agent** (documente les valeurs). Génère aussi une **vignette** pour la grille. Corrige l'orientation EXIF. Les formats que Chromium ne sait pas décoder (par exemple HEIC) sont refusés avec un message clair, ou convertis si une solution fiable existe.
- **Sons : aucune limite de durée ni de taille.** Copie le fichier tel quel. Les formats non lisibles par le moteur audio de Chromium sont refusés à l'import avec un message clair (vérifie la lisibilité à l'import, pas seulement à la lecture).
- **Métadonnées** (catégories, éléments, légendes, chemins, dates) : stockage local structuré, choix de la technologie **au choix de l'agent** (JSON, SQLite ou autre), justifié. Exigences :
  - schéma **versionné** avec mécanisme de migration (même minimal) ;
  - **écritures atomiques** (écriture dans un fichier temporaire puis renommage, ou transaction), pas de corruption en cas d'arrêt brutal ;
  - identifiants uniques stables ;
  - détection au démarrage des éléments dont un fichier est manquant (affichage d'un état dégradé plutôt qu'un plantage).
- Nettoyage : aucun fichier orphelin après annulation d'ajout ou suppression.
- Les données **survivent** aux mises à jour et à la réinstallation. La désinstallation **ne supprime pas** les données par défaut (à documenter).
- Journalisation d'erreurs : fichier local uniquement, dans le dossier de données, avec rotation simple (au choix de l'agent).

## 5. Sécurité Electron (obligatoire)

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` pour le renderer. Aucun module Node accessible depuis l'interface.
- Le preload expose une **API typée minimale** via `contextBridge`. Aucune exposition d'`ipcRenderer` brut. Le main process **valide toutes les entrées IPC** (types, longueurs, identifiants existants, chemins confinés au dossier de données : pas de traversée de répertoire).
- **Aucun chargement de `file://` arbitraire depuis l'interface.** Les médias sont servis au renderer par un **protocole personnalisé** limité au dossier de données (par exemple `clicksound-media://`), avec prise en charge des requêtes `Range` si l'audio l'exige. Ne désactive jamais `webSecurity`.
- **Content Security Policy stricte** (aucune origine distante, aucun `unsafe-eval`).
- Refuse toute navigation externe (`will-navigate`), toute ouverture de nouvelle fenêtre (`setWindowOpenHandler`) et toute demande de permission du navigateur.
- Outils de développement désactivés en release.
- Exécute `npm audit` et traite les vulnérabilités de niveau élevé des dépendances de production.

## 6. Qualité du code

- Code **commenté en français** (intentions et choix non évidents, pas de commentaires redondants).
- Architecture claire : séparation main / preload / renderer / types partagés, services indépendants de l'interface (stockage, import de médias, lecture audio), contrat IPC défini dans un module de types partagé.
- Gestion d'erreurs explicite pour : annulation d'une boîte de dialogue, fichier illisible, disque plein, échec d'écriture, droits insuffisants.
- Pas de code mort, pas de `console.log` résiduel en release.
- `tsc --noEmit`, le linter (ESLint avec règles TypeScript) et les tests unitaires des services passent sans erreur.

## 7. Icône

Une icône source est fournie : le fichier SVG `audio-lines-glass.svg` (cinq barres verticales arrondies de hauteurs variables formant une forme d'onde audio). **Place-le dans `assets/source/audio-lines-glass.svg` à la racine du projet** (je le copierai avant que tu commences ; vérifie sa présence).

Points techniques à traiter :
- Le SVG utilise **`currentColor`**, des dégradés d'opacité et des masques, sur un fond transparent. Rasterisé tel quel, il sort noir. Remplace `currentColor` par une couleur explicite choisie avec la palette de l'application, et ajoute un fond adapté à l'icône Windows (fond uni ou dégradé, coins arrondis, au choix de l'agent).
- Vérifie que l'outil de rasterisation (par exemple `@resvg/resvg-js`, `sharp` ou équivalent) **gère les masques et dégradés** : compare le rendu au SVG d'origine et corrige si les barres sont déformées ou absentes.
- Produis un fichier **`.ico` multi-résolutions** (16, 24, 32, 48, 64, 128 et 256 px, dont l'entrée 256 px en PNG), utilisé pour l'exécutable, l'installateur, le raccourci et la fenêtre. Ne redessine pas l'icône : conserve la géométrie fournie.
- Conserve le script de génération dans le dépôt pour pouvoir régénérer.
- Vérifie le rendu de l'icône dans l'Explorateur, la barre des tâches et la fenêtre.

## 8. Build et livraison (installé manuellement)

Livrables : **un installateur `.exe` (NSIS)** et **une version portable `.exe`**, tous deux pour Windows x64, produits par **electron-builder** (ou outil équivalent justifié) **sans compte cloud**.

À fournir, testé :
1. Configuration d'**installateur NSIS par utilisateur** (installation sans droits administrateur, raccourci Bureau et menu Démarrer, désinstalleur, **données conservées à la désinstallation**). Nom de fichier explicite incluant le nom et la version.
2. Commande de **build** complète (`npm run dist` ou équivalent) et commande de build de test sans installateur (dossier décompressé).
3. **Environnement de build** : au début, détecte le système d'exploitation de la machine.
   - Sous **Windows** : build direct.
   - Sous **Linux ou macOS** : la production d'un installateur NSIS exige Wine (ou un runner Windows). Propose-moi les deux options (Wine local, ou workflow **GitHub Actions** sur `windows-latest` qui produit les artefacts), explique les limites de chacune et **attends mon choix** avant d'implémenter.
4. **Signature de code** : sans certificat, l'exécutable n'est pas signé et Windows SmartScreen ainsi que certains antivirus afficheront un avertissement à l'installation. Documente :
   - le comportement sans signature et la procédure pour l'utilisateur (« Informations complémentaires » puis « Exécuter quand même ») ;
   - la **configuration de signature** dans electron-builder avec un certificat (fichier `.pfx` ou service de signature), lue depuis des **variables d'environnement ou un fichier local ignoré par Git**, jamais écrite dans le code ni dans le README ;
   - la **vérification** avec `signtool verify /pa /v` ;
   - les options réalistes (certificat de signature de code acheté, service de signature managé) et leurs limites, sans en imposer.
5. Génération d'un **fichier de sommes de contrôle SHA-256** des livrables.
6. **Versionnement** : règle de montée de version (`package.json`, source unique de vérité) et consigne de conserver le même `appId` pour que les mises à jour par-dessus une installation existante conservent les données.
7. Vérification qu'en release l'application **ne contient aucune dépendance au serveur de développement**, fonctionne **sans réseau** (carte réseau désactivée) et sans Node.js installé sur la machine.
8. **Taille et démarrage** : mesure et documente la taille des livrables et le temps de démarrage à froid ; supprime les dépendances inutiles du paquet final.

## 9. Livrables

- Code source complet, commenté, TypeScript strict.
- **README** en français, contenant : prérequis et vérification de l'environnement, installation, lancement en développement, architecture et décisions techniques (choix « au choix de l'agent » justifiés), commandes de build, environnement de build retenu, signature de code et vérification, installation et désinstallation, emplacement des données, comportement de SmartScreen, dépannage des erreurs de build courantes (modules natifs, Wine, antivirus).
- Scripts utilitaires (génération d'icône, build, somme de contrôle) documentés.
- Installateur NSIS `.exe`, version portable `.exe` et fichier de sommes de contrôle.

## 10. Plan d'exécution (dans l'ordre)

1. **Vérification de l'environnement** : système d'exploitation, `node -v`, `npm -v`, accès réseau pour le build. Détermination de l'environnement de build (section 8.3). *Vérification : `npm` fonctionne et la décision d'environnement de build est prise avec moi.*
2. **Initialisation du projet** Electron + TypeScript strict (main, preload, renderer), outil de build choisi et documenté, protocole personnalisé et paramètres de sécurité en place. *Vérification : une fenêtre vide s'ouvre en mode développement, `tsc --noEmit` passe.*
3. **Icône** : génération du `.ico` et intégration. *Vérification : rendu correct dans la fenêtre et l'Explorateur.*
4. **Couche de stockage** : modèle de données typé, persistance des métadonnées, copie de fichiers, migrations, nettoyage. *Vérification : tests unitaires des services (création, suppression, annulation sans orphelin, relecture après redémarrage, écriture atomique).*
5. **Catégories** : écran d'accueil, création, états vides. *Vérification : persistance après fermeture complète de l'application.*
6. **Ajout d'un élément** : boîtes de dialogue natives, compression et vignette, validation de lisibilité audio, légende, annulation propre. *Vérification : un fichier de chaque format courant (JPEG, PNG, WebP ; MP3, M4A, WAV, OGG) et un format refusé avec message clair.*
7. **Grille et lecture audio** : colonnes adaptatives, lecture, un seul son à la fois, relance, surbrillance, gestion des erreurs, clavier. *Vérification : clics rapides successifs sur plusieurs éléments, pas de chevauchement de sons.*
8. **Modification de la légende et suppression avec confirmation** (menu contextuel). *Vérification : aucun fichier résiduel après suppression.*
9. **Performance** : ajout programmatique de plusieurs centaines d'éléments de test, mesure de la fluidité du défilement et de la mémoire, puis nettoyage des données de test. *Vérification : défilement fluide, pas de saturation mémoire.*
10. **Sécurité** : revue de la section 5 (CSP, IPC, navigation, permissions), `npm audit`. *Vérification : liste de contrôle cochée dans le README.*
11. **Build final** : installateur NSIS et version portable, sommes de contrôle, installation sur une machine ou VM Windows propre (sans Node.js), test hors ligne, test de mise à jour par-dessus une installation existante, test de désinstallation avec conservation des données.
12. **Finalisation** : README, vérification `tsc --noEmit`, linter et tests, relecture de la liste des dépendances.

## 11. Critères d'acceptation

- [ ] L'installateur s'exécute sur Windows 10/11 x64 sans droits administrateur, sans Node.js installé, et l'application démarre vide, sans réseau.
- [ ] Création d'une catégorie, ajout d'un élément (photo + fichier son + légende optionnelle) en moins de 5 clics.
- [ ] Un clic sur une photo joue son son ; un nouveau clic relance ; un clic sur une autre photo coupe le son précédent ; surbrillance pendant la lecture uniquement.
- [ ] Légende modifiable ; suppression avec confirmation, fichiers supprimés.
- [ ] Les données survivent à la fermeture, au redémarrage de Windows, à une mise à jour et à la désinstallation.
- [ ] Aucun accès réseau, aucun contenu distant, paramètres de sécurité Electron conformes à la section 5.
- [ ] Grille fluide avec plusieurs centaines d'éléments ; colonnes qui s'adaptent au redimensionnement de la fenêtre.
- [ ] Interface en français, icône fournie correctement rendue, navigation clavier fonctionnelle.
- [ ] `tsc --noEmit`, linter et tests sans erreur ; README complet ; build reproductible ; sommes de contrôle fournies.

## 12. Hors périmètre (ne pas implémenter)

Webcam, enregistrement micro, plusieurs sons par photo, remplacement de la photo ou du son, réordonnancement, renommage ou suppression de catégorie, pagination, glisser-déposer de fichiers, export/import/sauvegarde, synchronisation, code PIN ou protection, contenu préchargé, mise à jour automatique, publication sur le Microsoft Store, macOS, Linux, Windows ARM64, multilingue.
