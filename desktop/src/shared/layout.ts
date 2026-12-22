/** Largeur cible d'une cellule, choisie pour garder des vignettes lisibles. */
export const LARGEUR_CELLULE_CIBLE = 168;

/** Nombre maximal de colonnes, pour éviter des cellules trop petites sur grand écran. */
export const COLONNES_MAX = 6;

/** Calcule le nombre de colonnes à partir de la largeur disponible. */
export function calculerColonnes(largeur: number): number {
  if (!Number.isFinite(largeur) || largeur <= 0) {
    return 1;
  }

  return Math.min(COLONNES_MAX, Math.max(1, Math.floor(largeur / LARGEUR_CELLULE_CIBLE)));
}

/** Calcule le nombre de lignes nécessaires pour un nombre d'éléments donné. */
export function calculerLignes(nombreElements: number, colonnes: number): number {
  if (nombreElements <= 0 || colonnes <= 0) {
    return 0;
  }

  return Math.ceil(nombreElements / colonnes);
}
