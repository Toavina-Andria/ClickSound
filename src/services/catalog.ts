import type { Category, Item } from '../types/models';
import { normalizeName, validateCategoryName } from '../utils/helpers';

export interface CatalogState {
  categories: Category[];
  items: Item[];
}

export interface NewItemInput {
  categoryId: string;
  caption: string;
  photoUri: string;
  thumbnailUri: string;
  audioUri: string;
}

export const emptyCatalog: CatalogState = { categories: [], items: [] };

/**
 * Fonctions pures du catalogue : elles rendent les tests de création, suppression,
 * détection de fichiers manquants et nettoyage indépendants de SQLite et du filesystem.
 */

export function createCategory(
  state: CatalogState,
  name: string,
  id: string,
  now: number,
): CatalogState | null {
  if (validateCategoryName(name, state.categories.map((category) => category.name)) !== null) {
    return null;
  }
  return {
    ...state,
    categories: [
      ...state.categories,
      { id, name: normalizeName(name), createdAt: now, coverUri: null },
    ],
  };
}

export function addItem(
  state: CatalogState,
  input: NewItemInput,
  id: string,
  now: number,
): CatalogState | null {
  if (!state.categories.some((category) => category.id === input.categoryId)) {
    return null;
  }
  return {
    ...state,
    items: [
      ...state.items,
      {
        id,
        categoryId: input.categoryId,
        caption: input.caption.trim(),
        photoUri: input.photoUri,
        thumbnailUri: input.thumbnailUri,
        audioUri: input.audioUri,
        createdAt: now,
      },
    ],
  };
}

export function updateCaption(state: CatalogState, itemId: string, caption: string): CatalogState {
  return {
    ...state,
    items: state.items.map((item) =>
      item.id === itemId ? { ...item, caption: caption.trim() } : item,
    ),
  };
}

export function removeItem(state: CatalogState, itemId: string): CatalogState {
  return { ...state, items: state.items.filter((item) => item.id !== itemId) };
}

/** Supprime une catégorie et ses éléments, sans toucher au reste du catalogue. */
export function removeCategory(state: CatalogState, categoryId: string): CatalogState {
  return {
    categories: state.categories.filter((category) => category.id !== categoryId),
    items: state.items.filter((item) => item.categoryId !== categoryId),
  };
}

/** Identifiants des éléments dont au moins un fichier n'existe plus. */
export function detectMissingItems(
  state: CatalogState,
  exists: (uri: string) => boolean,
): string[] {
  return state.items
    .filter(
      (item) =>
        !exists(item.photoUri) || !exists(item.thumbnailUri) || !exists(item.audioUri),
    )
    .map((item) => item.id);
}

/** Fichiers présents dans le dossier média mais plus référencés (annulation ou suppression). */
export function detectOrphanUris(state: CatalogState, storedUris: string[]): string[] {
  const referenced = new Set<string>();
  for (const item of state.items) {
    referenced.add(item.photoUri);
    referenced.add(item.thumbnailUri);
    referenced.add(item.audioUri);
  }
  return storedUris.filter((uri) => !referenced.has(uri));
}
