import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Génère le fichier de sommes SHA-256 des livrables Windows. */
const dossierSortie = join(new URL('..', import.meta.url).pathname, 'release');

async function main(): Promise<void> {
  const noms = (await readdir(dossierSortie))
    .filter((nom) => nom.toLowerCase().endsWith('.exe'))
    .sort();

  if (noms.length === 0) {
    throw new Error('Aucun livrable .exe trouvé dans release/.');
  }

  const lignes: string[] = [];

  for (const nom of noms) {
    const octets = await readFile(join(dossierSortie, nom));
    const empreinte = createHash('sha256').update(octets).digest('hex');
    lignes.push(`${empreinte}  ${nom}`);
  }

  const contenu = `${lignes.join('\n')}\n`;
  await writeFile(join(dossierSortie, 'SHA256SUMS.txt'), contenu, 'utf8');
  process.stdout.write(contenu);
}

void main();
