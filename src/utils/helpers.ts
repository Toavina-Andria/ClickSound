import { LAYOUT } from '../constants/theme';
import { TEXTS } from '../constants/texts';

/** Identifiant stable généré localement : UUID natif indisponible sur toutes les versions RN. */
export function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Normalise un nom saisi (espaces redundants supprimés) avant validation et stockage. */
export function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/** Renvoie un message d'erreur français ou null si le nom est valide. */
export function validateCategoryName(value: string, existingNames: string[]): string | null {
  const name = normalizeName(value);
  if (name.length === 0) {
    return TEXTS.categoryRequired;
  }
  if (name.length > 40) {
    return TEXTS.categoryTooLong;
  }
  const lower = name.toLocaleLowerCase('fr');
  if (existingNames.some((existing) => existing.toLocaleLowerCase('fr') === lower)) {
    return TEXTS.categoryDuplicate;
  }
  return null;
}

export function validateCaption(value: string): string | null {
  return value.trim().length > 120 ? TEXTS.captionTooLong : null;
}

/** Nombre de colonnes calculé à partir de la largeur disponible et d'une cellule cible. */
export function computeColumns(width: number): number {
  const usable = Math.max(0, width - LAYOUT.padding * 2);
  const raw = Math.floor((usable + LAYOUT.gap) / (LAYOUT.targetCellWidth + LAYOUT.gap));
  return Math.min(LAYOUT.maxColumns, Math.max(LAYOUT.minColumns, raw));
}

/** Transforme une erreur technique en message lisible, sans exposer de détail interne. */
export function toUserMessage(error: unknown, fallback: string = TEXTS.errorGeneric): string {
  if (error instanceof Error && /nospace|enospc|insufficient/i.test(error.message)) {
    return TEXTS.errorStorage;
  }
  return fallback;
}
