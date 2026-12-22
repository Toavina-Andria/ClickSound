import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
const paquet = '@img/sharp-win32-x64@0.35.6';
const dossier = join(racine, 'build', 'native', '@img', 'sharp-win32-x64');
const binaire = join(dossier, 'lib', 'sharp-win32-x64-0.35.6.node');
const cible = join(racine, 'node_modules', '@img', 'sharp-win32-x64');

/**
 * Récupère le binaire natif Windows x64 de sharp, puis le place dans node_modules juste
 * avant le build. npm ignore ce paquet sur Linux/macOS (champ `os`) ; une installation
 * forcée est en plus supprimée par electron-builder. La copie locale garantit que le
 * module figure dans le manifeste de l'asar et qu'il est dépaqueté par `asarUnpack`.
 * Sans cela, Electron ne résout pas `@img/sharp-win32-x64` depuis le main process et
 * affiche « Could not load the "sharp" module using the win32-x64 runtime ».
 */
export function preparerBinaireWin32(): void {
  telechargerSiBesoin();

  rmSync(cible, { recursive: true, force: true });
  mkdirSync(cible, { recursive: true });
  cpSync(dossier, cible, { recursive: true });

  if (!existsSync(join(cible, 'lib', 'sharp-win32-x64-0.35.6.node'))) {
    throw new Error('Le binaire sharp Windows x64 est absent de node_modules après copie.');
  }
}

function telechargerSiBesoin(): void {
  if (existsSync(binaire)) {
    return;
  }

  const options = {
    cwd: racine,
    stdio: 'inherit' as const,
    shell: process.platform === 'win32'
  };

  mkdirSync(dossier, { recursive: true });
  process.stdout.write(`Téléchargement du binaire Windows de sharp (${paquet})...\n`);

  const pack = spawnSync('npm', ['pack', paquet, '--pack-destination', dossier], options);
  if (pack.status !== 0) {
    throw new Error('Impossible de télécharger le binaire sharp pour Windows x64.');
  }

  const archives = readdirSync(dossier).filter(
    (nom) => nom.startsWith('img-sharp-win32-x64-') && nom.endsWith('.tgz')
  );
  const archive = archives[0];
  if (archive === undefined) {
    throw new Error('Archive npm du binaire sharp introuvable.');
  }

  const extraction = spawnSync(
    'tar',
    ['-xzf', join(dossier, archive), '-C', dossier, '--strip-components=1'],
    options
  );

  rmSync(join(dossier, archive), { force: true });

  if (extraction.status !== 0) {
    throw new Error("Impossible d'extraire le binaire sharp pour Windows x64.");
  }

  if (!existsSync(binaire)) {
    throw new Error('Le binaire sharp Windows x64 est absent après extraction.');
  }
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  preparerBinaireWin32();
}
