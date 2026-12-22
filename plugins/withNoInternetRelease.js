const fs = require('node:fs');
const path = require('node:path');
const { withAndroidManifest } = require('expo/config-plugins');

/**
 * La variante debug a besoin de INTERNET pour Metro.
 * La variante release doit rester hors ligne et ne déclarer que les permissions
 * réellement utilisées : on ajoute un manifeste de source set release qui retire
 * les permissions inutiles après fusion.
 */
const UNUSED_IN_RELEASE = [
  'android.permission.INTERNET',
  'android.permission.READ_EXTERNAL_STORAGE',
  'android.permission.WRITE_EXTERNAL_STORAGE',
  'android.permission.SYSTEM_ALERT_WINDOW',
  'android.permission.VIBRATE',
];

module.exports = function withMinimalReleasePermissions(config) {
  return withAndroidManifest(config, (modified) => {
    const releaseDirectory = path.join(
      modified.modRequest.projectRoot,
      'android/app/src/release',
    );
    fs.mkdirSync(releaseDirectory, { recursive: true });
    const removals = UNUSED_IN_RELEASE.map(
      (permission) =>
        `  <uses-permission android:name="${permission}" tools:node="remove" />`,
    ).join('\n');
    fs.writeFileSync(
      path.join(releaseDirectory, 'AndroidManifest.xml'),
      [
        '<manifest xmlns:android="http://schemas.android.com/apk/res/android"',
        '    xmlns:tools="http://schemas.android.com/tools">',
        removals,
        '</manifest>',
        '',
      ].join('\n'),
    );
    return modified;
  });
};
