import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { preparerBinaireWin32 } from './prepare-win32-native';

/**
 * Build Windows reproductible depuis Windows, Linux ou macOS.
 * Sous Linux/macOS, Wine est configuré localement : aucun réglage global de la machine.
 */
const racine = fileURLToPath(new URL('..', import.meta.url));
const cible = process.argv[2] === 'dir' ? 'dir' : 'dist';

if (process.platform !== 'win32') {
  process.env['WINEARCH'] = 'win64';
  process.env['WINEPREFIX'] = join(racine, '.wine');
  process.env['WINEDEBUG'] = '-all';
  process.stdout.write(`Build Windows via Wine local : ${process.env['WINEPREFIX']}\n`);
}

preparerBinaireWin32();

const argumentsBuilder =
  cible === 'dir'
    ? ['exec', '--', 'electron-builder', '--win', 'dir', '--x64']
    : ['exec', '--', 'electron-builder', '--win', '--x64'];

const build = spawnSync('npm', argumentsBuilder, {
  cwd: racine,
  stdio: 'inherit',
  shell: process.platform === 'win32'
});

if (build.status !== 0) {
  throw new Error('La génération des livrables Windows a échoué.');
}
