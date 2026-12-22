import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = resolve(root, 'assets/source/audio-lines-glass.svg');
const source = readFileSync(sourcePath, 'utf8');

const PRIMARY = '#1D4ED8';
const BACKGROUND = '#F8FAFC';

/**
 * Le SVG source utilise currentColor, des masques et des dégradés d'opacité.
 * resvg les prend en charge ; on remplace seulement la couleur et la fenêtre
 * de dessin pour agrandir la forme d'onde sans toucher à sa géométrie.
 */
function glyphSvg(size, color, fillRatio = 0.66) {
  const viewSize = 24 / fillRatio;
  const offset = -(viewSize - 24) / 2;
  return source
    .replaceAll('currentColor', color)
    .replace('width="24" height="24"', `width="${size}" height="${size}"`)
    .replace(
      'viewBox="0 0 24 24"',
      `viewBox="${offset} ${offset} ${viewSize} ${viewSize}"`,
    )
    .replace('overflow="visible"', 'overflow="hidden"');
}

function render(svg) {
  return new Resvg(svg, { fitTo: { mode: 'original' } }).render().asPng();
}

function compose(size, background, glyphPng) {
  const rect = background
    ? `<rect width="${size}" height="${size}" fill="${background}" />`
    : '';
  const image = glyphPng
    ? `<image x="0" y="0" width="${size}" height="${size}" href="data:image/png;base64,${glyphPng.toString('base64')}" />`
    : '';
  return render(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${rect}${image}</svg>`,
  );
}

function write(name, buffer) {
  const target = resolve(root, 'assets', name);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, buffer);
  console.log(`assets/${name}`);
}

const blueGlyph = render(glyphSvg(1024, PRIMARY));
const whiteGlyph = render(glyphSvg(1024, '#FFFFFF'));

write('icon.png', compose(1024, BACKGROUND, blueGlyph));
write('android-icon-foreground.png', compose(1024, null, blueGlyph));
write('android-icon-background.png', compose(1024, BACKGROUND, null));
write('android-icon-monochrome.png', compose(1024, null, whiteGlyph));
write('splash-icon.png', compose(1024, BACKGROUND, null));

const faviconGlyph = render(glyphSvg(48, PRIMARY));
write('favicon.png', compose(48, BACKGROUND, faviconGlyph));
