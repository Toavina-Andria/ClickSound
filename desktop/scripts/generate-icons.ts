import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';

/**
 * Génère l'icône Windows multi-résolutions à partir du SVG fourni.
 * La géométrie des cinq barres est conservée : seul `currentColor` est remplacé.
 */
const TAILLES = [16, 24, 32, 48, 64, 128, 256] as const;
const COULEUR_BARRES = '#4A71E0';
const FOND_HAUT = '#F8FAFC';
const FOND_BAS = '#DCE7FF';

const racineProjet = new URL('..', import.meta.url).pathname;
const racineDepot = join(racineProjet, '..');
const sourceSvg = join(racineDepot, 'assets/source/audio-lines-glass.svg');
const dossierSortie = join(racineProjet, 'build');

async function main(): Promise<void> {
  await mkdir(dossierSortie, { recursive: true });
  const svgOriginal = await readFile(sourceSvg, 'utf8');
  const contenu = svgOriginal
    .replace(/^<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replaceAll('currentColor', COULEUR_BARRES)
    .trim();

  const images: Buffer[] = [];

  for (const taille of TAILLES) {
    const svg = construireSvg(contenu, taille);
    const png = new Resvg(svg, {
      fitTo: { mode: 'width', value: taille },
      background: 'transparent'
    })
      .render()
      .asPng();

    await verifierRendu(png, taille);
    images.push(png);

    if (taille === 256) {
      await writeFile(join(dossierSortie, 'icon-256.png'), png);
    }
  }

  const ico = assembleIco(images);
  await writeFile(join(dossierSortie, 'icon.ico'), ico);
  process.stdout.write(
    `Icône générée : ${join(dossierSortie, 'icon.ico')} (${TAILLES.join(', ')} px)\n`
  );
}

/** Entoure le SVG d'un fond clair arrondi, sans modifier les barres. */
function construireSvg(contenu: string, taille: number): string {
  const rayon = 5;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${taille}" height="${taille}" viewBox="0 0 24 24">
    <defs>
      <linearGradient id="fond-clicksound" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${FOND_HAUT}"/>
        <stop offset="1" stop-color="${FOND_BAS}"/>
      </linearGradient>
      <clipPath id="coins-clicksound"><rect x="0" y="0" width="24" height="24" rx="${rayon}"/></clipPath>
    </defs>
    <g clip-path="url(#coins-clicksound)">
      <rect x="0" y="0" width="24" height="24" fill="url(#fond-clicksound)"/>
      <g transform="translate(2.2 2.2) scale(0.816)">${contenu}</g>
    </g>
  </svg>`;
}

/** Vérifie que les masques et dégradés du SVG donnent bien des barres bleues visibles. */
async function verifierRendu(png: Buffer, taille: number): Promise<void> {
  const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let pixelsBleus = 0;

  for (let index = 0; index < data.length; index += info.channels) {
    const r = data[index] ?? 0;
    const b = data[index + 2] ?? 0;
    if (b > r + 40) {
      pixelsBleus += 1;
    }
  }

  const seuil = Math.max(2, Math.floor(taille * 0.6));
  if (pixelsBleus < seuil) {
    throw new Error(`Rendu d'icône invalide à ${taille} px : barres absentes ou déformées.`);
  }
}

/** Écrit un conteneur ICO avec des entrées PNG (y compris l'entrée 256 px). */
function assembleIco(images: readonly Buffer[]): Buffer {
  const enTete = Buffer.alloc(6);
  enTete.writeUInt16LE(0, 0);
  enTete.writeUInt16LE(1, 2);
  enTete.writeUInt16LE(images.length, 4);

  const entrées = Buffer.alloc(16 * images.length);
  let decalage = enTete.length + entrées.length;

  images.forEach((image, index) => {
    const taille = TAILLES[index];
    if (taille === undefined) {
      throw new Error('Taille d’icône manquante.');
    }

    const octetTaille = taille === 256 ? 0 : taille;
    const base = index * 16;
    entrées.writeUInt8(octetTaille, base);
    entrées.writeUInt8(octetTaille, base + 1);
    entrées.writeUInt8(0, base + 2);
    entrées.writeUInt8(0, base + 3);
    entrées.writeUInt16LE(1, base + 4);
    entrées.writeUInt16LE(32, base + 6);
    entrées.writeUInt32LE(image.length, base + 8);
    entrées.writeUInt32LE(decalage, base + 12);
    decalage += image.length;
  });

  return Buffer.concat([enTete, entrées, ...images]);
}

void main();
