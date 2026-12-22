import { randomUUID } from 'node:crypto';
import {
  access,
  mkdir,
  open,
  readFile,
  rename,
  rm,
  writeFile
} from 'node:fs/promises';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { AppError } from '../shared/errors';
import {
  validerId,
  validerLegende,
  validerNomCategorie
} from '../shared/validation';
import type { CatalogItem, Category } from '../shared/types';

/** Version du schéma JSON. Toute évolution passera par `migrerEtat`. */
export const VERSION_SCHEMA = 2;

interface PersistedCategory {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  /** Vignette 320 px stockée dans `vignettes/`, ou null pour le badge par défaut. */
  readonly coverFile: string | null;
}

interface PersistedItem {
  readonly id: string;
  readonly categoryId: string;
  readonly photoFile: string;
  readonly thumbnailFile: string;
  readonly audioFile: string;
  readonly caption: string;
  readonly createdAt: string;
}

interface EtatPersiste {
  readonly schemaVersion: number;
  readonly categories: PersistedCategory[];
  readonly items: PersistedItem[];
}

export interface CheminsDonnees {
  readonly racine: string;
  readonly fichierEtat: string;
  readonly racineMedia: string;
  readonly dossierPhotos: string;
  readonly dossierVignettes: string;
  readonly dossierAudios: string;
  readonly dossierBrouillons: string;
}

/** Fichiers préparés par le service média, en attente de validation. */
export interface FichiersBrouillon {
  readonly draftId: string;
  readonly extensionAudio: string;
}

/** Calcule tous les chemins internes à partir du dossier de données utilisateur. */
export function creerCheminsDonnees(racine: string): CheminsDonnees {
  const racineMedia = join(racine, 'media');

  return {
    racine,
    fichierEtat: join(racine, 'catalogue.json'),
    racineMedia,
    dossierPhotos: join(racineMedia, 'photos'),
    dossierVignettes: join(racineMedia, 'vignettes'),
    dossierAudios: join(racineMedia, 'audios'),
    dossierBrouillons: join(racineMedia, '.brouillons')
  };
}

/** Stockage local versionné, avec écritures atomiques par renommage. */
export class Stockage {
  readonly chemins: CheminsDonnees;

  constructor(racine: string) {
    this.chemins = creerCheminsDonnees(racine);
  }

  /** Crée l'arborescence et un état vide au premier lancement. */
  async initialiser(): Promise<void> {
    await Promise.all([
      mkdir(this.chemins.dossierPhotos, { recursive: true }),
      mkdir(this.chemins.dossierVignettes, { recursive: true }),
      mkdir(this.chemins.dossierAudios, { recursive: true }),
      mkdir(join(this.chemins.dossierBrouillons, 'photos'), { recursive: true }),
      mkdir(join(this.chemins.dossierBrouillons, 'vignettes'), { recursive: true }),
      mkdir(join(this.chemins.dossierBrouillons, 'audios'), { recursive: true })
    ]);

    try {
      await access(this.chemins.fichierEtat);
    } catch {
      await this.ecrireEtat(etatVide());
    }
  }

  async listerCategories(): Promise<Category[]> {
    const etat = await this.lireEtat();
    return etat.categories.map((categorie) => ({
      id: categorie.id,
      name: categorie.name,
      createdAt: categorie.createdAt,
      coverPath: categorie.coverFile
    }));
  }

  /** Crée une catégorie et, si un brouillon est fourni, lui associe son image. */
  async creerCategorie(nomSaisi: unknown, couvertureSaisie?: unknown): Promise<Category> {
    const nom = validerNomCategorie(nomSaisi);
    const brouillonImage = this.validerCouverture(couvertureSaisie);
    const etat = await this.lireEtat();

    const doublon = etat.categories.some(
      (categorie) => categorie.name.toLocaleLowerCase('fr') === nom.toLocaleLowerCase('fr')
    );
    if (doublon) {
      throw new AppError('DOUBLON', 'Une catégorie porte déjà ce nom.');
    }

    const id = randomUUID();
    const cheminCouverture = `vignettes/${id}.jpg`;
    const coverFile = brouillonImage === null ? null : cheminCouverture;
    const categorie: PersistedCategory = {
      id,
      name: nom,
      createdAt: new Date().toISOString(),
      coverFile
    };

    if (brouillonImage !== null) {
      await this.deplacerCouverture(brouillonImage, cheminCouverture);
    }

    try {
      await this.ecrireEtat({ ...etat, categories: [...etat.categories, categorie] });
    } catch (erreur) {
      if (coverFile !== null) {
        await rm(this.cheminMedia(coverFile), { force: true }).catch(() => undefined);
      }
      throw erreur;
    }

    return {
      id: categorie.id,
      name: categorie.name,
      createdAt: categorie.createdAt,
      coverPath: coverFile
    };
  }

  /** Remplace l'image d'une catégorie et supprime l'ancienne après écriture. */
  async modifierCouvertureCategorie(
    categoryIdSaisi: unknown,
    couvertureSaisie: unknown
  ): Promise<Category> {
    const categoryId = validerId(categoryIdSaisi, 'Identifiant de catégorie');
    const brouillonImage = this.validerCouverture(couvertureSaisie, false);
    if (brouillonImage === null) {
      throw new AppError('VALIDATION', 'Identifiant de couverture invalide.');
    }

    const etat = await this.lireEtat();
    const categorie = etat.categories.find((candidate) => candidate.id === categoryId);
    if (!categorie) {
      throw new AppError('INTROUVABLE', 'Cette catégorie n’existe plus.');
    }

    const nouvelleCouverture = `vignettes/${randomUUID()}.jpg`;
    const ancienneCouverture = categorie.coverFile;
    await this.deplacerCouverture(brouillonImage, nouvelleCouverture);

    const modifiee: PersistedCategory = { ...categorie, coverFile: nouvelleCouverture };
    try {
      await this.ecrireEtat({
        ...etat,
        categories: etat.categories.map((candidate) =>
          candidate.id === categoryId ? modifiee : candidate
        )
      });
    } catch (erreur) {
      await rm(this.cheminMedia(nouvelleCouverture), { force: true }).catch(() => undefined);
      throw erreur;
    }

    if (ancienneCouverture !== null) {
      try {
        await rm(this.cheminMedia(ancienneCouverture), { force: true });
      } catch {
        await this.ecrireEtat(etat).catch(() => undefined);
        await rm(this.cheminMedia(nouvelleCouverture), { force: true }).catch(() => undefined);
        throw new AppError('STOCKAGE', "L'ancienne image de la catégorie n'a pas pu être supprimée.");
      }
    }

    return {
      id: modifiee.id,
      name: modifiee.name,
      createdAt: modifiee.createdAt,
      coverPath: nouvelleCouverture
    };
  }

  async listerElements(categoryIdSaisi: unknown): Promise<CatalogItem[]> {
    const categoryId = validerId(categoryIdSaisi, 'Identifiant de catégorie');
    const etat = await this.lireEtat();

    if (!etat.categories.some((categorie) => categorie.id === categoryId)) {
      throw new AppError('INTROUVABLE', 'Cette catégorie n’existe plus.');
    }

    const elements = etat.items.filter((item) => item.categoryId === categoryId);

    return Promise.all(
      elements.map(async (item) => {
        const [photoPresente, vignettePresente, audioPresent] = await Promise.all([
          this.existe(item.photoFile),
          this.existe(item.thumbnailFile),
          this.existe(item.audioFile)
        ]);

        return {
          ...item,
          photoPath: item.photoFile,
          thumbnailPath: item.thumbnailFile,
          audioPath: item.audioFile,
          missingPhoto: !photoPresente || !vignettePresente,
          missingAudio: !audioPresent
        };
      })
    );
  }

  /**
   * Intègre un brouillon : déplacement des fichiers puis écriture atomique.
   * Si l'écriture échoue, les fichiers déplacés sont supprimés pour éviter tout orphelin.
   */
  async ajouterElement(
    categoryIdSaisi: unknown,
    brouillon: FichiersBrouillon,
    legendeSaisie: unknown
  ): Promise<CatalogItem> {
    const categoryId = validerId(categoryIdSaisi, 'Identifiant de catégorie');
    const draftId = validerId(brouillon.draftId, 'Identifiant de brouillon');
    const legende = validerLegende(legendeSaisie);
    const etat = await this.lireEtat();

    if (!etat.categories.some((categorie) => categorie.id === categoryId)) {
      throw new AppError('INTROUVABLE', 'Cette catégorie n’existe plus.');
    }

    const id = randomUUID();
    const photoFile = `photos/${id}.jpg`;
    const thumbnailFile = `vignettes/${id}.jpg`;
    const audioFile = `audios/${id}${brouillon.extensionAudio}`;

    const sourcePhoto = this.cheminBrouillon('photos', `${draftId}.jpg`);
    const sourceVignette = this.cheminBrouillon('vignettes', `${draftId}.jpg`);
    const sourceAudio = this.cheminBrouillon('audios', `${draftId}${brouillon.extensionAudio}`);
    const ciblePhoto = this.cheminMedia(photoFile);
    const cibleVignette = this.cheminMedia(thumbnailFile);
    const cibleAudio = this.cheminMedia(audioFile);

    const deplacements: Array<[string, string]> = [
      [sourcePhoto, ciblePhoto],
      [sourceVignette, cibleVignette],
      [sourceAudio, cibleAudio]
    ];

    const deplaces: string[] = [];
    try {
      for (const [source, cible] of deplacements) {
        await rename(source, cible);
        deplaces.push(cible);
      }
    } catch (erreur) {
      await Promise.allSettled(deplaces.map((chemin) => rm(chemin, { force: true })));
      throw new AppError('STOCKAGE', "L'ajout a échoué pendant le déplacement des fichiers.", {
        cause: erreur
      });
    }

    const item: PersistedItem = {
      id,
      categoryId,
      photoFile,
      thumbnailFile,
      audioFile,
      caption: legende,
      createdAt: new Date().toISOString()
    };

    try {
      await this.ecrireEtat({ ...etat, items: [...etat.items, item] });
    } catch (erreur) {
      await Promise.allSettled(deplaces.map((chemin) => rm(chemin, { force: true })));
      throw erreur;
    }

    return {
      ...item,
      photoPath: photoFile,
      thumbnailPath: thumbnailFile,
      audioPath: audioFile,
      missingPhoto: false,
      missingAudio: false
    };
  }

  async modifierLegende(itemIdSaisi: unknown, legendeSaisie: unknown): Promise<CatalogItem> {
    const itemId = validerId(itemIdSaisi, 'Identifiant de l’élément');
    const legende = validerLegende(legendeSaisie);
    const etat = await this.lireEtat();
    const item = etat.items.find((candidat) => candidat.id === itemId);

    if (!item) {
      throw new AppError('INTROUVABLE', 'Cet élément n’existe plus.');
    }

    const modifie: PersistedItem = { ...item, caption: legende };
    await this.ecrireEtat({
      ...etat,
      items: etat.items.map((candidat) => (candidat.id === itemId ? modifie : candidat))
    });

    const [photoPresente, vignettePresente, audioPresent] = await Promise.all([
      this.existe(modifie.photoFile),
      this.existe(modifie.thumbnailFile),
      this.existe(modifie.audioFile)
    ]);

    return {
      ...modifie,
      photoPath: modifie.photoFile,
      thumbnailPath: modifie.thumbnailFile,
      audioPath: modifie.audioFile,
      missingPhoto: !photoPresente || !vignettePresente,
      missingAudio: !audioPresent
    };
  }

  /** Supprime la fiche puis les fichiers ; en cas d'échec d'écriture, la fiche est restaurée. */
  async supprimerElement(itemIdSaisi: unknown): Promise<void> {
    const itemId = validerId(itemIdSaisi, 'Identifiant de l’élément');
    const etat = await this.lireEtat();
    const item = etat.items.find((candidat) => candidat.id === itemId);

    if (!item) {
      throw new AppError('INTROUVABLE', 'Cet élément n’existe plus.');
    }

    const etatSansItem: EtatPersiste = {
      ...etat,
      items: etat.items.filter((candidat) => candidat.id !== itemId)
    };

    await this.ecrireEtat(etatSansItem);

    const fichiers = [item.photoFile, item.thumbnailFile, item.audioFile];
    const resultats = await Promise.allSettled(
      fichiers.map((chemin) => rm(this.cheminMedia(chemin), { force: true }))
    );

    if (resultats.some((resultat) => resultat.status === 'rejected')) {
      // La fiche est restaurée : l'élément apparaîtra en état dégradé plutôt que de laisser un orphelin.
      await this.ecrireEtat(etat);
      throw new AppError('STOCKAGE', "Les fichiers de l'élément n'ont pas pu être supprimés.");
    }
  }

  /**
   * Supprime la catégorie, ses fiches puis leurs médias.
   * Si un fichier ne peut pas être effacé, l'état est restauré pour éviter tout orphelin.
   */
  async supprimerCategorie(categoryIdSaisi: unknown): Promise<void> {
    const categoryId = validerId(categoryIdSaisi, 'Identifiant de catégorie');
    const etat = await this.lireEtat();

    const categorie = etat.categories.find((candidate) => candidate.id === categoryId);
    if (!categorie) {
      throw new AppError('INTROUVABLE', 'Cette catégorie n’existe plus.');
    }

    const elements = etat.items.filter((item) => item.categoryId === categoryId);
    const etatSansCategorie: EtatPersiste = {
      ...etat,
      categories: etat.categories.filter((categorie) => categorie.id !== categoryId),
      items: etat.items.filter((item) => item.categoryId !== categoryId)
    };

    await this.ecrireEtat(etatSansCategorie);

    const fichiers = [
      ...elements.flatMap((item) => [item.photoFile, item.thumbnailFile, item.audioFile]),
      ...(categorie.coverFile === null ? [] : [categorie.coverFile])
    ];
    const resultats = await Promise.allSettled(
      fichiers.map(async (chemin) => rm(this.cheminMedia(chemin), { force: true }))
    );

    if (resultats.some((resultat) => resultat.status === 'rejected')) {
      await this.ecrireEtat(etat);
      throw new AppError('STOCKAGE', "Les fichiers de la catégorie n'ont pas pu être supprimés.");
    }
  }

  /** Chemin absolu confiné au dossier des médias. */
  cheminMedia(cheminRelatif: string): string {
    return this.confiner(this.chemins.racineMedia, cheminRelatif);
  }

  private cheminBrouillon(sousDossier: 'photos' | 'vignettes' | 'audios', nom: string): string {
    return confinerChemin(join(this.chemins.dossierBrouillons, sousDossier), nom);
  }

  private validerCouverture(valeur: unknown, facultatif = true): string | null {
    if (facultatif && (valeur === undefined || valeur === null)) {
      return null;
    }

    return validerId(valeur, 'Identifiant de couverture');
  }

  private async deplacerCouverture(draftId: string, coverFile: string): Promise<void> {
    const source = this.cheminBrouillon('vignettes', `${draftId}.jpg`);
    const cible = this.cheminMedia(coverFile);
    try {
      await rename(source, cible);
    } catch (erreur) {
      throw new AppError('STOCKAGE', "L'image de la catégorie n'a pas pu être enregistrée.", {
        cause: erreur
      });
    }
  }

  private confiner(racine: string, cheminRelatif: string): string {
    return confinerChemin(racine, cheminRelatif);
  }

  private async existe(cheminRelatif: string): Promise<boolean> {
    try {
      await access(this.cheminMedia(cheminRelatif));
      return true;
    } catch {
      return false;
    }
  }

  private async lireEtat(): Promise<EtatPersiste> {
    try {
      const brut = await readFile(this.chemins.fichierEtat, 'utf8');
      const valeur = JSON.parse(brut) as unknown;
      const etat = migrerEtat(valeur);
      const versionLue =
        typeof valeur === 'object' && valeur !== null && 'schemaVersion' in valeur
          ? (valeur as { schemaVersion?: unknown }).schemaVersion
          : 0;

      // Persiste la migration dès la première lecture pour eviter de la rejouer.
      if (versionLue !== VERSION_SCHEMA) {
        await this.ecrireEtat(etat);
      }

      return etat;
    } catch (erreur) {
      if (erreur instanceof AppError) {
        throw erreur;
      }

      throw new AppError(
        'STOCKAGE',
        'Le fichier de données est illisible. Vérifiez le journal d’erreurs local.'
      );
    }
  }

  private async ecrireEtat(etat: EtatPersiste): Promise<void> {
    const temporaire = join(this.chemins.racine, `.catalogue-${randomUUID()}.tmp`);
    const handle = await open(temporaire, 'wx', 0o600);

    try {
      await handle.writeFile(`${JSON.stringify(etat, null, 2)}\n`, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }

    try {
      await rename(temporaire, this.chemins.fichierEtat);
    } catch (erreur) {
      await rm(temporaire, { force: true });
      throw new AppError('STOCKAGE', "L'écriture des données a échoué.", { cause: erreur });
    }
  }
}

function etatVide(): EtatPersiste {
  return { schemaVersion: VERSION_SCHEMA, categories: [], items: [] };
}

/** Empêche toute traversée de répertoire dans un chemin de média. */
export function confinerChemin(racine: string, cheminRelatif: string): string {
  if (cheminRelatif.includes('\0') || cheminRelatif.includes('..')) {
    throw new AppError('VALIDATION', 'Chemin de média invalide.');
  }

  const cible = resolve(racine, cheminRelatif);
  const relatif = relative(racine, cible);
  if (relatif.startsWith('..') || isAbsolute(relatif)) {
    throw new AppError('VALIDATION', 'Chemin de média hors du dossier autorisé.');
  }

  return cible;
}

/** Migration minimale et vérification de forme de l'état persistant. */
export function migrerEtat(valeur: unknown): EtatPersiste {
  if (typeof valeur !== 'object' || valeur === null) {
    return etatVide();
  }

  const objet = valeur as Record<string, unknown>;
  const version = typeof objet.schemaVersion === 'number' ? objet.schemaVersion : 0;

  if (version > VERSION_SCHEMA) {
    throw new AppError(
      'STOCKAGE',
      'Ces données proviennent d’une version plus récente de ClickSound.'
    );
  }

  if (version < VERSION_SCHEMA) {
    // Migration depuis v1 ou un état sans version : la couverture absente devient `null`.
    return {
      schemaVersion: VERSION_SCHEMA,
      categories: estTableau(objet.categories)
        ? objet.categories.map(normaliserCategorie).filter((c): c is PersistedCategory => c !== null)
        : [],
      items: estTableau(objet.items) ? objet.items.filter(estItem) : []
    };
  }

  if (!estTableau(objet.categories) || !estTableau(objet.items)) {
    throw new AppError('STOCKAGE', 'Le fichier de données est invalide.');
  }

  return {
    schemaVersion: VERSION_SCHEMA,
    categories: objet.categories
      .map(normaliserCategorie)
      .filter((c): c is PersistedCategory => c !== null),
    items: objet.items.filter(estItem)
  };
}

function estTableau(valeur: unknown): valeur is unknown[] {
  return Array.isArray(valeur);
}

function estEnregistrement(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === 'object' && valeur !== null;
}

const CHEMIN_COUVERTURE = /^vignettes\/[0-9a-f-]{36}\.jpg$/i;

/** Normalise une catégorie persistée, y compris les états antérieurs sans couverture. */
function normaliserCategorie(valeur: unknown): PersistedCategory | null {
  if (
    !estEnregistrement(valeur) ||
    typeof valeur.id !== 'string' ||
    typeof valeur.name !== 'string' ||
    typeof valeur.createdAt !== 'string'
  ) {
    return null;
  }

  const couverture = valeur.coverFile;
  const coverFile =
    typeof couverture === 'string' && CHEMIN_COUVERTURE.test(couverture) ? couverture : null;

  return {
    id: valeur.id,
    name: valeur.name,
    createdAt: valeur.createdAt,
    coverFile
  };
}

function estItem(valeur: unknown): valeur is PersistedItem {
  return (
    estEnregistrement(valeur) &&
    typeof valeur.id === 'string' &&
    typeof valeur.categoryId === 'string' &&
    typeof valeur.photoFile === 'string' &&
    typeof valeur.thumbnailFile === 'string' &&
    typeof valeur.audioFile === 'string' &&
    typeof valeur.caption === 'string' &&
    typeof valeur.createdAt === 'string'
  );
}

/** Réexport utile aux tests : écrit un fichier de données brut. */
export async function ecrireFichierBrut(chemin: string, contenu: string): Promise<void> {
  await writeFile(chemin, contenu, 'utf8');
}
