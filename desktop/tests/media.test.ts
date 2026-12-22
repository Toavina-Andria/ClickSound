import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { urlMedia } from '../src/shared/media-url';
import { ServiceMedia } from '../src/main/media';
import { Stockage } from '../src/main/storage';

const BROUILLON = '33333333-3333-4333-8333-333333333333';

describe('ServiceMedia', () => {
  let racine: string;
  let stockage: Stockage;
  let media: ServiceMedia;

  beforeEach(async () => {
    racine = await mkdtemp(join(tmpdir(), 'clicksound-media-'));
    stockage = new Stockage(racine);
    await stockage.initialiser();
    media = new ServiceMedia(stockage);
  });

  afterEach(async () => {
    await rm(racine, { recursive: true, force: true });
  });

  it('compresse une photo, génère une vignette carrée et corrige l’orientation EXIF', async () => {
    const photo = join(racine, 'photo-orientee.jpg');
    const audio = join(racine, 'son.mp3');

    const image = sharp({
      create: { width: 900, height: 450, channels: 3, background: '#4a71e0' }
    }).jpeg();

    await image.withMetadata({ orientation: 6 }).toFile(photo);
    await writeFile(audio, 'contenu audio factice');

    const brouillon = await media.preparerBrouillon(photo, audio);
    expect(brouillon.extensionAudio).toBe('.mp3');

    const informationsPhoto = await sharp(
      join(stockage.chemins.dossierBrouillons, 'photos', `${brouillon.draftId}.jpg`)
    ).metadata();
    const informationsVignette = await sharp(
      join(stockage.chemins.dossierBrouillons, 'vignettes', `${brouillon.draftId}.jpg`)
    ).metadata();

    // Après rotation EXIF, le paysage 900x450 devient un portrait 450x900.
    expect(informationsPhoto.width).toBe(450);
    expect(informationsPhoto.height).toBe(900);
    expect(informationsVignette.width).toBe(320);
    expect(informationsVignette.height).toBe(320);

    const octetsAudio = await readFile(
      join(stockage.chemins.dossierBrouillons, 'audios', `${brouillon.draftId}.mp3`)
    );
    expect(octetsAudio.toString()).toBe('contenu audio factice');
  });

  it('prépare une couverture carrée et nettoie le brouillon en cas d’image illisible', async () => {
    const imageSource = join(racine, 'couverture.jpg');
    await sharp({
      create: { width: 900, height: 450, channels: 3, background: '#1d4ed8' }
    })
      .jpeg()
      .toFile(imageSource);

    const draftId = await media.preparerCouverture(imageSource);
    const informations = await sharp(
      join(stockage.chemins.dossierBrouillons, 'vignettes', `${draftId}.jpg`)
    ).metadata();
    expect(informations.width).toBe(320);
    expect(informations.height).toBe(320);

    const mauvaiseImage = join(racine, 'mauvaise-couverture.png');
    await writeFile(mauvaiseImage, 'pas une image');
    await expect(media.preparerCouverture(mauvaiseImage)).rejects.toMatchObject({
      code: 'ILLISIBLE'
    });
    expect(await readdir(join(stockage.chemins.dossierBrouillons, 'vignettes'))).toHaveLength(1);
  });

  it('accepte le WebP et limite la plus grande dimension à 1600 px', async () => {
    const photo = join(racine, 'grande.webp');
    const audio = join(racine, 'son.wav');

    await sharp({
      create: { width: 2400, height: 1200, channels: 3, background: '#123456' }
    })
      .webp()
      .toFile(photo);
    await writeFile(audio, 'wav factice');

    const brouillon = await media.preparerBrouillon(photo, audio);
    const informations = await sharp(
      join(stockage.chemins.dossierBrouillons, 'photos', `${brouillon.draftId}.jpg`)
    ).metadata();

    expect(informations.format).toBe('jpeg');
    expect(informations.width).toBe(1600);
    expect(informations.height).toBe(800);
  });

  it('refuse une image illisible et nettoie les fichiers déjà préparés', async () => {
    const photo = join(racine, 'faux.png');
    const audio = join(racine, 'son.flac');

    await writeFile(photo, 'ceci n’est pas une image');
    await writeFile(audio, 'flac factice');

    await expect(media.preparerBrouillon(photo, audio)).rejects.toMatchObject({
      code: 'ILLISIBLE'
    });

    expect(await readdir(join(stockage.chemins.dossierBrouillons, 'photos'))).toEqual([]);
    expect(await readdir(join(stockage.chemins.dossierBrouillons, 'audios'))).toEqual([]);
  });

  it('refuse un son vide et retire le brouillon', async () => {
    const photo = join(racine, 'photo.png');
    const audio = join(racine, 'vide.ogg');

    await sharp({
      create: { width: 20, height: 20, channels: 3, background: '#ffffff' }
    })
      .png()
      .toFile(photo);
    await writeFile(audio, '');

    await expect(media.preparerBrouillon(photo, audio)).rejects.toMatchObject({
      code: 'ILLISIBLE'
    });

    await media.nettoyer(BROUILLON);
    expect(await readdir(join(stockage.chemins.dossierBrouillons, 'vignettes'))).toEqual([]);
  });

  it('construit des URLs strictement locales au protocole média', () => {
    expect(urlMedia('photos/abc.jpg')).toBe('clicksound-media://media/photos/abc.jpg');
  });
});
