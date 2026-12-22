import { AppError } from './errors';
import { TEXTES } from './text';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Longueurs maximales choisies pour garder l'interface lisible et les chemins sûrs. */
export const LIMITES = {
  nomCategorie: 60,
  legende: 200
} as const;

/** Valide un nom de catégorie saisi par l'utilisateur. */
export function validerNomCategorie(valeur: unknown): string {
  if (typeof valeur !== 'string') {
    throw new AppError('VALIDATION', TEXTES.nomCategorieInvalide);
  }

  const nom = valeur.trim();
  if (nom.length < 1 || nom.length > LIMITES.nomCategorie) {
    throw new AppError('VALIDATION', TEXTES.nomCategorieInvalide);
  }

  return nom;
}

/** Valide une légende facultative. */
export function validerLegende(valeur: unknown): string {
  if (valeur === undefined || valeur === null || valeur === '') {
    return '';
  }

  if (typeof valeur !== 'string') {
    throw new AppError('VALIDATION', TEXTES.legendeInvalide);
  }

  const legende = valeur.trim();
  if (legende.length > LIMITES.legende) {
    throw new AppError('VALIDATION', TEXTES.legendeInvalide);
  }

  return legende;
}

/** Valide un identifiant avant toute recherche ou suppression. */
export function validerId(valeur: unknown, champ = 'identifiant'): string {
  if (typeof valeur !== 'string' || !UUID.test(valeur)) {
    throw new AppError('VALIDATION', `${champ} invalide.`);
  }

  return valeur;
}

/** Extensions acceptées pour les photos, en minuscules. */
export const EXTENSIONS_PHOTO = ['.jpg', '.jpeg', '.png', '.webp'] as const;

/** Extensions acceptées pour les sons, en minuscules. */
export const EXTENSIONS_AUDIO = [
  '.mp3',
  '.m4a',
  '.aac',
  '.wav',
  '.ogg',
  '.oga',
  '.opus',
  '.flac'
] as const;

/** Vérifie l'extension d'un fichier choisi via la boîte de dialogue native. */
export function verifierExtension(chemin: string, extensions: readonly string[]): string {
  const ext = extensionDe(chemin);
  if (!extensions.includes(ext)) {
    throw new AppError('FORMAT', 'Ce format de fichier n’est pas pris en charge.');
  }

  return ext;
}

/** Retourne l'extension normalisée d'un chemin. */
export function extensionDe(chemin: string): string {
  const nom = chemin.split(/[\\/]/).pop() ?? '';
  const point = nom.lastIndexOf('.');
  return point === -1 ? '' : nom.slice(point).toLowerCase();
}
