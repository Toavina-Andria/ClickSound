const { withAppBuildGradle } = require('expo/config-plugins');

const KEYSTORE_PROPERTIES = `
// Signature release : lue depuis android/keystore.properties (fichier local ignoré par Git).
def clicksoundKeystoreFile = rootProject.file("keystore.properties")
def clicksoundKeystore = new Properties()
if (clicksoundKeystoreFile.exists()) {
    clicksoundKeystore.load(new FileInputStream(clicksoundKeystoreFile))
}
`;

const RELEASE_SIGNING_BLOCK = `        // Présent même sans fichier de propriétés pour que Gradle garde une configuration valide.
        release {
            if (clicksoundKeystoreFile.exists()) {
                storeFile file(clicksoundKeystore['storeFile'])
                storePassword clicksoundKeystore['storePassword']
                keyAlias clicksoundKeystore['keyAlias']
                keyPassword clicksoundKeystore['keyPassword']
            }
        }
`;

const RELEASE_SIGNING_CONFIG = `
    signingConfigs {
${RELEASE_SIGNING_BLOCK}    }
`;

/** Injecte la configuration de signature release sans jamais écrire de secret dans le dépôt. */
module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (modified) => {
    let contents = modified.modResults.contents;

    if (!contents.includes('clicksoundKeystoreFile')) {
      contents = contents.replace(
        'apply plugin: "com.android.application"',
        `${KEYSTORE_PROPERTIES}\napply plugin: "com.android.application"`,
      );
    }

    if (!contents.includes('signingConfigs {')) {
      contents = contents.replace(/android\s*\{/, `android {\n${RELEASE_SIGNING_CONFIG}`);
    } else if (!contents.includes(RELEASE_SIGNING_BLOCK.trim())) {
      // Expo génère déjà un bloc signingConfigs pour le debug : on y ajoute le bloc release.
      contents = contents.replace(
        /(signingConfigs\s*\{)/,
        `$1\n${RELEASE_SIGNING_BLOCK}`,
      );
    }

    const buildTypesIndex = contents.indexOf('buildTypes {');
    if (buildTypesIndex !== -1) {
      const releaseIndex = contents.indexOf('release {', buildTypesIndex);
      if (releaseIndex !== -1) {
        const releaseEnd = contents.indexOf('\n    }', releaseIndex);
        if (releaseEnd !== -1) {
          const releaseBlock = contents.slice(releaseIndex, releaseEnd);
          const debugSigning = 'signingConfig signingConfigs.debug';
          const positionInRelease = releaseBlock.indexOf(debugSigning);
          if (positionInRelease !== -1) {
            // On ne touche pas au bloc debug, qui doit continuer à utiliser le keystore de debug.
            const absolutePosition = releaseIndex + positionInRelease;
            contents =
              contents.slice(0, absolutePosition) +
              'signingConfig signingConfigs.release' +
              contents.slice(absolutePosition + debugSigning.length);
          } else if (!releaseBlock.includes('signingConfig')) {
            contents =
              contents.slice(0, releaseEnd) +
              '\n            signingConfig signingConfigs.release' +
              contents.slice(releaseEnd);
          }
        }
      }
    }

    modified.modResults.contents = contents;
    return modified;
  });
};
