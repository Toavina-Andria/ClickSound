import { randomUUID } from 'node:crypto';
import { copyFile, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type sharpType from 'sharp';
import { AppError } from '../shared/errors';
import {
  EXTENSIONS_AUDIO,
  EXTENSIONS_PHOTO,
  extensionDe,
  verifierExtension
} from '../shared/validation';
import { confinerChemin, type FichiersBrouillon, type Stockage } from './storage';

const TAILLE_PHOTO_MAX = 1600;
const TAILLE_VIGNETTE = 320;
const QUALITE_PHOTO = 82;
const QUALITE_VIGNETTE = 70;
const LIMITE_PIXELS = 80_000_000;

type SharpModule = typeof sharpType;

let moduleSharp: SharpModule | null = null;

/**
 * Charge sharp seulement au premier import de photo. Ainsi, un module natif manquant
 * n'empêche pas l'ouverture de l'application : l'erreur est alors locale à l'import.
 */
async function chargerSharp(): Promise<SharpModule> {
  if (moduleSharp === null) {
    try {
      moduleSharp = (await import('sharp')).default;
    } catch (erreur) {
      throw new AppError(
        'STOCKAGE',
        'Le module de traitement des images est indisponible dans cette installation.',
        { cause: erreur }
      );
    }
  }

  return moduleSharp;
}

/** Prépare les fichiers importés dans une zone temporaire, sans toucher au catalogue. */
export class ServiceMedia {
  constructor(private readonly stockage: Stockage) {}

  /**
   * Décode, redresse (EXIF), compresse et vignette la photo, puis copie le son tel quel.
   * Tout est écrit dans le dossier des brouillons : une annulation ne laisse aucun fichier.
   */
  async preparerBrouillon(cheminPhoto: string, cheminAudio: string): Promise<FichiersBrouillon> {
    const sharp = await chargerSharp();
    const extensionAudio = verifierExtension(cheminAudio, EXTENSIONS_AUDIO);
    verifierExtension(cheminPhoto, EXTENSIONS_PHOTO);

    const draftId = randomUUID();
    const ciblePhoto = this.cheminBrouillon('photos', `${draftId}.jpg`);
    const cibleVignette = this.cheminBrouillon('vignettes', `${draftId}.jpg`);
    const cibleAudio = this.cheminBrouillon('audios', `${draftId}${extensionAudio}`);

    try {
      const octetsPhoto = await readFile(cheminPhoto);
      const image = sharp(octetsPhoto, {
        failOn: 'error',
        limitInputPixels: LIMITE_PIXELS
      }).rotate();

      await Promise.all([
        image
          .clone()
          .resize(TAILLE_PHOTO_MAX, TAILLE_PHOTO_MAX, {
            fit: 'inside',
            withoutEnlargement: true
          })
          .jpeg({ quality: QUALITE_PHOTO, mozjpeg: true })
          .toFile(ciblePhoto),
        image
          .clone()
          .resize(TAILLE_VIGNETTE, TAILLE_VIGNETTE, { fit: 'cover' })
          .jpeg({ quality: QUALITE_VIGNETTE, mozjpeg: true })
          .toFile(cibleVignette)
      ]);

      const informationsAudio = await stat(cheminAudio);
      if (!informationsAudio.isFile() || informationsAudio.size === 0) {
        throw new AppError('ILLISIBLE', 'Le fichier audio est vide.');
      }

      await copyFile(cheminAudio, cibleAudio);
    } catch (erreur) {
      await this.nettoyer(draftId);
      if (erreur instanceof AppError) {
        throw erreur;
      }

      throw new AppError(
        'ILLISIBLE',
        "Cette image est illisible ou n'est pas dans un format pris en charge."
      );
    }

    return { draftId, extensionAudio };
  }

  /** Prépare une couverture carrée dans les brouillons, sans toucher au catalogue. */
  async preparerCouverture(cheminImage: string): Promise<string> {
    const sharp = await chargerSharp();
    verifierExtension(cheminImage, EXTENSIONS_PHOTO);

    const draftId = randomUUID();
    const cible = this.cheminBrouillon('vignettes', `${draftId}.jpg`);

    try {
      const octets = await readFile(cheminImage);
      await sharp(octets, { failOn: 'error', limitInputPixels: LIMITE_PIXELS })
        .rotate()
        .resize(TAILLE_VIGNETTE, TAILLE_VIGNETTE, { fit: 'cover' })
        .jpeg({ quality: QUALITE_VIGNETTE, mozjpeg: true })
        .toFile(cible);
    } catch (erreur) {
      await this.nettoyer(draftId).catch(() => undefined);
      if (erreur instanceof AppError) {
        throw erreur;
      }

      throw new AppError(
        'ILLISIBLE',
        "Cette image est illisible ou n'est pas dans un format pris en charge."
      );
    }

    return draftId;
  }

  /** Retrouve l'extension du son d'un brouillon à partir des fichiers préparés. */
  async trouverExtensionAudio(draftId: string): Promise<string | null> {
    const identifiant = /^[0-9a-f-]{36}$/i.test(draftId) ? draftId : '';
    if (identifiant.length === 0) {
      return null;
    }

    const dossier = join(this.stockage.chemins.dossierBrouillons, 'audios');
    const noms = await readdir(dossier);
    const fichier = noms.find((nom) => nom.startsWith(`${identifiant}.`));

    return fichier === undefined ? null : extensionDe(fichier);
  }

  /** Retire tous les fichiers temporaires d'un brouillon, même après une annulation. */
  async nettoyer(draftId: string): Promise<void> {
    try {
      const validatedId = /^[0-9a-f-]{36}$/i.test(draftId) ? draftId : '';
      if (validatedId.length === 0) {
        return;
      }

      const sousDossiers = ['photos', 'vignettes', 'audios'] as const;
      await Promise.all(
        sousDossiers.map(async (sousDossier) => {
          const dossier = join(this.stockage.chemins.dossierBrouillons, sousDossier);
          const noms = await readdir(dossier);
          const aSupprimer = noms.filter((nom) => nom.startsWith(`${validatedId}.`));

          await Promise.all(
            aSupprimer.map((nom) =>
              rm(confinerChemin(dossier, nom), { force: true })
            )
          );
        })
      );
    } catch (erreur) {
      throw new AppError('STOCKAGE', "Le nettoyage du brouillon a échoué.", { cause: erreur });
    }
  }

  private cheminBrouillon(sousDossier: 'photos' | 'vignettes' | 'audios', nom: string): string {
    return confinerChemin(
      join(this.stockage.chemins.dossierBrouillons, sousDossier),
      nom
    );
  }
}
