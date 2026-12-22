import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppError } from '../src/shared/errors';
import { Stockage } from '../src/main/storage';

const CATEGORIE = '11111111-1111-4111-8111-111111111111';
const BROUILLON = '22222222-2222-4222-8222-222222222222';
const BROUILLON_AUTRE = '55555555-5555-4555-8555-555555555555';
const COUVERTURE = '66666666-6666-4666-8666-666666666666';
const COUVERTURE_2 = '77777777-7777-4777-8777-777777777777';

describe('Stockage local', () => {
  let racine: string;
  let stockage: Stockage;

  beforeEach(async () => {
    racine = await mkdtemp(join(tmpdir(), 'clicksound-storage-'));
    stockage = new Stockage(racine);
    await stockage.initialiser();
  });

  afterEach(async () => {
    await rm(racine, { recursive: true, force: true });
  });

  it('crée une catégorie et la relit après une nouvelle instance', async () => {
    const categorie = await stockage.creerCategorie('  Animaux  ');

    expect(categorie.name).toBe('Animaux');
    const relu = await new Stockage(racine).listerCategories();
    expect(relu).toEqual([categorie]);
    await expect(stockage.creerCategorie('animaux')).rejects.toMatchObject({
      code: 'DOUBLON'
    });
    await expect(stockage.creerCategorie('   ')).rejects.toBeInstanceOf(AppError);
  });

  it('associe une image à une catégorie, la remplace puis la supprime avec la catégorie', async () => {
    await preparerCouverture(stockage, COUVERTURE, 'premiere image');
    const categorie = await stockage.creerCategorie('Animaux', COUVERTURE);
    const premiereImage = categorie.coverPath;
    expect(premiereImage).toMatch(/^vignettes\/[0-9a-f-]+\.jpg$/);
    expect(await lireFichier(stockage.cheminMedia(premiereImage ?? ''))).toBe('premiere image');

    await preparerCouverture(stockage, COUVERTURE_2, 'deuxieme image');
    const modifiee = await stockage.modifierCouvertureCategorie(categorie.id, COUVERTURE_2);
    expect(modifiee.coverPath).not.toBe(premiereImage);
    expect(await lireFichier(stockage.cheminMedia(modifiee.coverPath ?? ''))).toBe(
      'deuxieme image'
    );
    await expect(stat(stockage.cheminMedia(premiereImage ?? ''))).rejects.toThrow();

    await stockage.supprimerCategorie(categorie.id);
    await expect(stat(stockage.cheminMedia(modifiee.coverPath ?? ''))).rejects.toThrow();
    expect(await readdir(stockage.chemins.dossierVignettes)).toEqual([]);
  });

  it('refuse une couverture mal identifiée et garde la catégorie inchangée', async () => {
    await expect(stockage.creerCategorie('Animaux', 'pas-un-uuid')).rejects.toBeInstanceOf(
      AppError
    );
    const categorie = await stockage.creerCategorie('Animaux');
    expect(categorie.coverPath).toBeNull();
    await expect(
      stockage.modifierCouvertureCategorie(categorie.id, 'pas-un-uuid')
    ).rejects.toBeInstanceOf(AppError);
  });

  it('ajoute un élément, modifie la légende puis supprime tous ses fichiers', async () => {
    const categorie = await stockage.creerCategorie('Animaux');
    await preparerBrouillon(stockage, BROUILLON, '.mp3');

    const element = await stockage.ajouterElement(categorie.id, {
      draftId: BROUILLON,
      extensionAudio: '.mp3'
    }, 'Mon chat');

    expect(element.caption).toBe('Mon chat');
    expect(element.missingPhoto).toBe(false);
    expect(await lireFichier(stockage.cheminMedia(element.photoPath))).toBe('photo');
    expect(await lireFichier(stockage.cheminMedia(element.audioPath))).toBe('audio');

    const modifie = await stockage.modifierLegende(element.id, 'Mon chat endormi');
    expect(modifie.caption).toBe('Mon chat endormi');

    await stockage.supprimerElement(element.id);
    await expect(stat(stockage.cheminMedia(element.photoPath))).rejects.toThrow();
    await expect(stat(stockage.cheminMedia(element.audioPath))).rejects.toThrow();
    expect(await stockage.listerElements(categorie.id)).toEqual([]);
  });

  it('supprime une catégorie, ses éléments et ses fichiers sans toucher aux autres', async () => {
    const categorie = await stockage.creerCategorie('Animaux');
    const autre = await stockage.creerCategorie('Voyages');
    await preparerBrouillon(stockage, BROUILLON, '.mp3');
    await preparerBrouillon(stockage, BROUILLON_AUTRE, '.flac');

    const element = await stockage.ajouterElement(
      categorie.id,
      { draftId: BROUILLON, extensionAudio: '.mp3' },
      'Mon chat'
    );
    const conserve = await stockage.ajouterElement(
      autre.id,
      { draftId: BROUILLON_AUTRE, extensionAudio: '.flac' },
      'La plage'
    );

    await stockage.supprimerCategorie(categorie.id);

    expect(await stockage.listerCategories()).toEqual([autre]);
    await expect(stockage.listerElements(categorie.id)).rejects.toMatchObject({
      code: 'INTROUVABLE'
    });
    expect(await stockage.listerElements(autre.id)).toHaveLength(1);
    await expect(stat(stockage.cheminMedia(element.photoPath))).rejects.toThrow();
    await expect(stat(stockage.cheminMedia(element.thumbnailPath))).rejects.toThrow();
    await expect(stat(stockage.cheminMedia(element.audioPath))).rejects.toThrow();
    expect(await lireFichier(stockage.cheminMedia(conserve.audioPath))).toBe('audio');
    expect(await readdir(stockage.chemins.dossierPhotos)).toHaveLength(1);
    expect(await readdir(stockage.chemins.dossierVignettes)).toHaveLength(1);
    expect(await readdir(stockage.chemins.dossierAudios)).toHaveLength(1);
  });

  it('refuse de supprimer une catégorie inconnue ou mal identifiée', async () => {
    await expect(stockage.supprimerCategorie('identifiant-invalide')).rejects.toBeInstanceOf(
      AppError
    );
    await expect(
      stockage.supprimerCategorie('33333333-3333-4333-8333-333333333333')
    ).rejects.toMatchObject({ code: 'INTROUVABLE' });
  });

  it('ne laisse aucun fichier final si le brouillon est incomplet', async () => {
    const categorie = await stockage.creerCategorie('Animaux');
    await writeFile(
      join(stockage.chemins.dossierBrouillons, 'photos', `${BROUILLON}.jpg`),
      'photo'
    );

    await expect(
      stockage.ajouterElement(categorie.id, { draftId: BROUILLON, extensionAudio: '.mp3' }, '')
    ).rejects.toBeInstanceOf(AppError);

    expect(await readdir(stockage.chemins.dossierPhotos)).toEqual([]);
    expect(await readdir(stockage.chemins.dossierAudios)).toEqual([]);
  });

  it('détecte un fichier manquant sans faire planter la lecture', async () => {
    const categorie = await stockage.creerCategorie('Animaux');
    await preparerBrouillon(stockage, BROUILLON, '.wav');

    const element = await stockage.ajouterElement(categorie.id, {
      draftId: BROUILLON,
      extensionAudio: '.wav'
    }, '');

    await rm(stockage.cheminMedia(element.audioPath));
    const elements = await stockage.listerElements(categorie.id);

    expect(elements).toHaveLength(1);
    expect(elements[0]?.missingAudio).toBe(true);
    expect(elements[0]?.missingPhoto).toBe(false);
  });

  it('signale une vignette manquante comme une photo indisponible', async () => {
    const categorie = await stockage.creerCategorie('Animaux');
    await preparerBrouillon(stockage, BROUILLON, '.mp3');

    const element = await stockage.ajouterElement(categorie.id, {
      draftId: BROUILLON,
      extensionAudio: '.mp3'
    }, '');

    await rm(stockage.cheminMedia(element.thumbnailPath));
    const elements = await stockage.listerElements(categorie.id);

    expect(elements[0]?.missingPhoto).toBe(true);
    expect(elements[0]?.missingAudio).toBe(false);
  });

  it('migre un état sans version et n’écrit jamais de fichier temporaire résiduel', async () => {
    await writeFile(
      stockage.chemins.fichierEtat,
      JSON.stringify({
        categories: [
          {
            id: CATEGORIE,
            name: 'Ancienne catégorie',
            createdAt: '2026-01-01T00:00:00.000Z'
          }
        ],
        items: []
      }),
      'utf8'
    );

    const categories = await stockage.listerCategories();
    expect(categories).toHaveLength(1);
    expect(categories[0]?.name).toBe('Ancienne catégorie');
    expect(categories[0]?.coverPath).toBeNull();

    const brut = JSON.parse(await readFile(stockage.chemins.fichierEtat, 'utf8')) as {
      schemaVersion: number;
    };
    expect(brut.schemaVersion).toBe(2);

    const temporaires = (await readdir(racine)).filter((nom) => nom.endsWith('.tmp'));
    expect(temporaires).toEqual([]);
  });
});

async function preparerBrouillon(
  stockage: Stockage,
  draftId: string,
  extensionAudio: string
): Promise<void> {
  await Promise.all([
    writeFile(
      join(stockage.chemins.dossierBrouillons, 'photos', `${draftId}.jpg`),
      'photo'
    ),
    writeFile(
      join(stockage.chemins.dossierBrouillons, 'vignettes', `${draftId}.jpg`),
      'vignette'
    ),
    writeFile(
      join(stockage.chemins.dossierBrouillons, 'audios', `${draftId}${extensionAudio}`),
      'audio'
    )
  ]);
}

async function preparerCouverture(
  stockage: Stockage,
  draftId: string,
  contenu: string
): Promise<void> {
  await writeFile(
    join(stockage.chemins.dossierBrouillons, 'vignettes', `${draftId}.jpg`),
    contenu
  );
}

async function lireFichier(chemin: string): Promise<string> {
  return readFile(chemin, 'utf8');
}
