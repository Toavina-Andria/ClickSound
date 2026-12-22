# Prompt de développement : ClickSound

## 0. Rôle et règles de travail

Tu es un ingénieur mobile senior (React Native, TypeScript, Android). Tu développes de bout en bout l'application **ClickSound**, de la création du projet jusqu'à un **APK release signé** installable sur un smartphone Android.

Règles :
1. **Aucune présomption silencieuse.** Si un point qui change le comportement visible de l'application n'est pas spécifié ici et n'est pas marqué « au choix de l'agent », pose la question avant d'implémenter.
2. Pour tout point marqué **« au choix de l'agent »**, tu décides, puis tu consignes la décision et sa justification dans le README (section « Décisions techniques »).
3. **Vérifie la documentation actuelle** de chaque bibliothèque avant de l'utiliser (API, version compatible avec la version de React Native retenue). N'utilise aucune bibliothèque dépréciée ou non maintenue. Ne te fie pas à ta mémoire pour les noms d'API.
4. Travaille par étapes dans l'ordre de la section 9. À la fin de chaque étape : exécute la vérification indiquée, corrige, puis résume en quelques lignes avant de passer à la suivante.
5. Ne modifie jamais la configuration Java ou Android **globale** de la machine : toute configuration reste locale au projet.

---

## 1. Objectif

Application mobile Android, **100 % hors ligne**, qui affiche une grille de photos organisées par catégories. Un **appui sur une photo joue le son qui lui est associé**. L'utilisateur peut ajouter et supprimer des éléments (photo + son + légende optionnelle) et modifier la légende.

- Nom de l'application : **ClickSound**
- Identifiant de package Android : `com.clicksound.app` (valeur par défaut, à définir en un seul endroit de la configuration)
- Langue de l'interface : **français** uniquement (aucune bibliothèque d'internationalisation requise, textes centralisés dans un fichier de constantes)
- Orientation : **portrait uniquement** (verrouillée dans la configuration native)
- Public : adolescents et adultes, sans contrainte d'accessibilité particulière. Interface lisible et simple, cibles tactiles d'au moins 48 dp.

## 2. Contraintes techniques

- **TypeScript en mode `strict`** (`"strict": true`, pas de `any` implicite, `tsc --noEmit` sans erreur). Pas de `// @ts-ignore` sans justification commentée.
- **React Native**. Le choix **Expo (dev build / prebuild) ou React Native CLI nu est au choix de l'agent** : choisis ce qui minimise la complexité pour ce périmètre (sélecteurs de médias, lecture audio, système de fichiers) et documente le choix.
- **Aucune dépendance réseau à l'exécution** : pas d'appel HTTP, pas de CDN, pas de police ou ressource distante, pas de télémétrie, pas de service cloud. Le **build** local ne doit pas non plus exiger de compte cloud (pas d'EAS Build obligatoire).
- **Android minimum : API 26 (Android 8.0)**. `targetSdk` : valeur recommandée par la version de la pile retenue.
- **Permissions Android minimales.** Utiliser les sélecteurs système (sélecteur de photos, sélecteur de documents) qui ne nécessitent pas de permission de lecture du stockage. Ne déclare aucune permission inutile (en particulier ni micro, ni caméra, ni INTERNET en release si la pile le permet). Liste finale des permissions à documenter dans le README.
- Environnement de développement : Android Studio et SDK Android installés, Node.js installé, **JDK 25 présent sur la machine**. Les versions actuelles de Gradle et de l'Android Gradle Plugin utilisées par React Native ne prennent pas en charge JDK 25. En première étape : exécute `java -version`, `node -v`, vérifie `ANDROID_HOME`, détermine le JDK requis par la pile retenue (probablement 17), puis configure-le **uniquement pour ce projet** (`JAVA_HOME` dans un script du projet, ou `org.gradle.java.home` / toolchain Gradle). Si un JDK compatible est absent, donne les commandes d'installation et attends ma confirmation.
- Les tests se feront sur émulateur Android Studio ou appareil. Fournis les commandes pour les deux.

## 3. Fonctionnalités

### 3.1 Structure de navigation
- **Écran d'accueil : liste des catégories.** Un bouton d'ajout permet de créer une catégorie (saisie d'un nom, non vide, longueur raisonnable, doublons refusés avec message).
- **Écran de catégorie : grille des éléments** de cette catégorie, avec un bouton d'ajout d'élément.
- Les catégories ne contiennent que des éléments (photo + son). Il n'y a **pas de pagination** et pas de sous-catégories.
- Le bouton retour système fonctionne de façon cohérente (écran de catégorie → accueil → quitte l'application).
- **L'application démarre vide**, avec des états vides explicites en français qui indiquent quoi faire (« Aucune catégorie. Appuyez sur + pour en créer une. »). Aucun contenu préchargé.

### 3.2 Éléments
Un élément = **1 photo + 1 son** (strictement un son par photo) + **légende texte optionnelle**.

Ajout d'un élément (dans une catégorie), enchaînement :
1. Choix de la **photo depuis la galerie** (sélecteur système). Pas d'appareil photo.
2. Choix du **son depuis un fichier existant** (sélecteur de documents, filtre `audio/*`). Pas d'enregistrement micro.
3. Saisie facultative d'une **légende**, avec un aperçu de la photo.
4. Validation : l'élément apparaît dans la grille. Annulation possible à chaque étape sans état résiduel (aucun fichier orphelin).

Modification : la **légende est modifiable après coup**. Rien d'autre n'est modifiable (pas de remplacement de photo ou de son, pas de réordonnancement).

Suppression : suppression d'un élément avec **boîte de confirmation simple** (« Supprimer cet élément ? » / Annuler / Supprimer). La suppression retire l'entrée **et** les fichiers associés du stockage.

Accès aux actions modifier/supprimer : appui long sur un élément ouvre un menu d'actions (Modifier la légende, Supprimer). Un appui court joue le son. Aucune protection par code : le mode édition n'est pas verrouillé.

### 3.3 Lecture du son
- **Appui court sur une photo = lecture du son associé.**
- **Un seul son à la fois** : démarrer un son arrête immédiatement celui en cours.
- **Appui pendant la lecture du même élément = relance depuis le début.**
- **Retour visuel : surbrillance de l'élément pendant toute la durée de la lecture**, retirée à la fin du son ou à son arrêt (y compris en cas d'erreur de lecture, ou lors du passage de l'application en arrière-plan).
- Libération correcte des ressources audio (pas de fuite de lecteur, pas de lecteur créé à chaque appui sans libération).
- Latence perçue minimale : précharge ou réutilise le lecteur de façon appropriée, en documentant l'approche.
- Fichier son manquant ou illisible : message d'erreur en français, l'application ne plante pas.

### 3.4 Grille
- **Colonnes adaptatives** : le nombre de colonnes est calculé à partir de la largeur disponible et d'une largeur de cellule cible (au choix de l'agent), et recalculé si la largeur change.
- **Vignettes arrondies**, ratio constant, légende affichée sous la photo lorsqu'elle existe (troncature propre sur 2 lignes).
- **Aucun nombre d'éléments maximal n'est fixé** : l'application doit rester fluide avec un grand nombre d'éléments (utiliser une liste virtualisée, vignettes légères, pas de décodage d'images pleine résolution dans la grille, clés stables).

### 3.5 Thème et style
- Thème clair/sombre **au choix de l'agent** (suivre le thème système est acceptable). Contraste texte/fond conforme WCAG AA.
- **Pas d'écran de démarrage personnalisé** : splash minimal (fond uni, sans logo animé), sans délai artificiel.
- Palette cohérente, dérivée de l'icône fournie (section 6) si possible.

## 4. Données et stockage (local uniquement)

- **Tout est stocké sur l'appareil**, dans l'espace privé de l'application. Pas de sauvegarde, d'export/import ni de synchronisation.
- À l'ajout, **copie les fichiers choisis** vers un dossier interne persistant de l'application (les URI renvoyés par les sélecteurs peuvent être temporaires ou révocables) et ne conserve que des chemins internes.
- **Photos : redimensionnement et compression automatiques à l'import.** Dimensions maximales et qualité JPEG **au choix de l'agent** (documente les valeurs). Génère aussi une **vignette** pour la grille. Corrige l'orientation EXIF.
- **Sons : aucune limite de durée ni de taille.** Copie le fichier tel quel. Les formats non lisibles par la plateforme sont refusés à l'import avec un message clair (vérifie la lisibilité à l'import, pas seulement à la lecture).
- **Métadonnées** (catégories, éléments, légendes, chemins, dates) : stockage local structuré, choix de la technologie **au choix de l'agent** (JSON atomique, base SQLite ou key-value), justifié. Exigences :
  - schéma **versionné** avec mécanisme de migration (même minimal) ;
  - **écritures atomiques**, pas de corruption en cas d'arrêt brutal ;
  - identifiants uniques stables ;
  - détection au démarrage des éléments dont un fichier est manquant (affichage d'un état dégradé plutôt qu'un plantage).
- Nettoyage : aucun fichier orphelin après annulation d'ajout ou suppression.

## 5. Qualité du code

- Code **commenté en français** (intentions et choix non évidents, pas de commentaires redondants).
- Architecture claire : séparation écrans / composants / services (stockage, audio, import de médias) / types. Services testables indépendamment de l'interface.
- Gestion d'erreurs explicite pour : annulation d'un sélecteur, fichier illisible, espace disque insuffisant, échec d'écriture.
- Pas de code mort, pas de `console.log` résiduel en release.
- `tsc --noEmit` et le linter configuré passent sans erreur ni avertissement bloquant.

## 6. Icône

Une icône source est fournie : le fichier SVG `audio-lines-glass.svg` (cinq barres verticales arrondies de hauteurs variables formant une forme d'onde audio). **Place-le dans `assets/source/audio-lines-glass.svg` à la racine du projet** (je le copierai avant que tu commences ; vérifie sa présence).

Points techniques à traiter :
- Le SVG utilise **`currentColor`**, des dégradés d'opacité et des masques, sur un fond transparent. Rasterisé tel quel, il sort noir. Remplace `currentColor` par une couleur explicite choisie avec la palette de l'application.
- Vérifie que l'outil de rasterisation (par exemple `@resvg/resvg-js`, `sharp` ou équivalent) **gère les masques et dégradés** : compare le rendu au SVG d'origine et corrige si les barres sont déformées ou absentes.
- Produis les assets Android : icône 1024×1024 PNG, **icône adaptative** (couche premier plan avec marge de sécurité de 66 % au centre, couche arrière-plan en couleur unie), et icône monochrome si la pile le permet. Ne redessine pas l'icône : conserve la géométrie fournie.
- Conserve le script de génération dans le dépôt pour pouvoir régénérer.
- Vérifie le rendu sur émulateur (icône ronde et carrée).

## 7. Build et livraison (APK installé manuellement)

Livrable : **un APK release signé**, installé par moi sur l'appareil de la personne (aucun Play Store, aucun envoi à distance).

À fournir, testé :
1. Commande de **build release local** (sans compte cloud) produisant un APK.
2. **Création du keystore** de signature avec `keytool` (algorithme, taille de clé et validité adaptés), stocké **hors du dépôt**, avec un fichier de propriétés local ignoré par Git (`.gitignore`). Les mots de passe ne sont jamais écrits dans le code ni dans le README.
3. Configuration de la **signature release dans Gradle** lue depuis ce fichier local.
4. **Vérification de la signature** avec `apksigner verify --print-certs` et de l'alignement avec `zipalign -c`.
5. Commande d'**installation par ADB** (`adb install -r`) et procédure d'installation manuelle (autoriser les sources inconnues) pour un APK copié sur le téléphone.
6. Règle de **versionnement** (`versionCode`, `versionName`) et consigne : **toujours signer avec le même keystore**, sinon les mises à jour par-dessus l'installation existante échouent et les données seraient perdues. Insiste sur la sauvegarde du keystore et de ses mots de passe.
7. Vérification qu'en release l'application **ne contient aucune dépendance au serveur de développement** (Metro) et fonctionne en mode avion.

## 8. Livrables

- Code source complet, commenté, TypeScript strict.
- **README** en français, contenant : prérequis et vérification de l'environnement (dont configuration JDK locale), installation, lancement en développement (émulateur et appareil), architecture et décisions techniques (choix « au choix de l'agent » justifiés), commandes de build release, création du keystore, signature, vérification, installation ADB et manuelle, liste des permissions, dépannage des erreurs de build courantes.
- Scripts utilitaires (génération d'icône, build release) documentés.
- APK release signé.

## 9. Plan d'exécution (dans l'ordre)

1. **Vérification de l'environnement** : `java -version`, `node -v`, `ANDROID_HOME`, SDK installé, émulateur ou appareil visible via `adb devices`. Configuration JDK locale. *Vérification : `./gradlew -v` fonctionne dans le projet.*
2. **Initialisation du projet** TypeScript strict, choix Expo ou CLI nu documenté, orientation portrait verrouillée, nom et package définis, permissions minimales. *Vérification : l'application vide se lance sur l'émulateur/appareil.*
3. **Icône** : génération et intégration. *Vérification : rendu correct sur l'émulateur.*
4. **Couche de stockage** : modèle de données typé, persistance des métadonnées, copie de fichiers, migrations, nettoyage. *Vérification : tests unitaires des services (création, suppression, annulation sans orphelin, relecture après redémarrage).*
5. **Catégories** : écran d'accueil, création, états vides. *Vérification : persistance après fermeture complète de l'application.*
6. **Ajout d'un élément** : sélection de la photo, compression et vignette, sélection du son, validation de lisibilité, légende, annulation propre. *Vérification : un élément de chaque type de fichier courant (JPEG, PNG, HEIC si possible ; MP3, M4A, WAV, OGG).*
7. **Grille et lecture audio** : colonnes adaptatives, lecture, un seul son à la fois, relance, surbrillance, gestion des erreurs et de l'arrière-plan. *Vérification : appuis rapides successifs sur plusieurs éléments, pas de chevauchement de sons.*
8. **Modification de la légende et suppression avec confirmation.** *Vérification : aucun fichier résiduel après suppression.*
9. **Performance** : ajout programmatique de plusieurs centaines d'éléments de test, mesure de la fluidité du défilement et de la mémoire, puis nettoyage des données de test. *Vérification : défilement fluide, pas de saturation mémoire.*
10. **Build release signé**, vérification de la signature, installation sur appareil ou émulateur, test en mode avion, test de mise à jour par-dessus une installation existante.
11. **Finalisation** : README, vérification `tsc --noEmit` et linter, relecture des permissions.

## 10. Critères d'acceptation

- [ ] L'application s'installe depuis l'APK signé et démarre vide, sans réseau.
- [ ] Création d'une catégorie, ajout d'un élément (photo galerie + fichier son + légende optionnelle) en moins de 5 appuis.
- [ ] Un appui sur une photo joue son son ; un nouvel appui relance ; un appui sur une autre photo coupe le son précédent ; surbrillance pendant la lecture uniquement.
- [ ] Légende modifiable ; suppression avec confirmation, fichiers supprimés.
- [ ] Les données survivent à la fermeture complète de l'application et au redémarrage de l'appareil.
- [ ] Aucune permission superflue, aucun accès réseau.
- [ ] Grille fluide avec plusieurs centaines d'éléments ; colonnes qui s'adaptent à l'écran.
- [ ] Portrait verrouillé, interface en français, icône fournie correctement rendue.
- [ ] `tsc --noEmit` sans erreur ; README complet ; procédure de signature reproductible.

## 11. Hors périmètre (ne pas implémenter)

Appareil photo, enregistrement micro, plusieurs sons par photo, remplacement de la photo ou du son, réordonnancement, renommage ou suppression de catégorie, pagination, export/import/sauvegarde, synchronisation, code PIN ou protection, contenu préchargé, publication sur le Play Store, mode paysage, multilingue.
