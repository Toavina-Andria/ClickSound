/** Catégorie affichée à l'accueil. */
export interface Category {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  /** Chemin relatif de l'image de couverture, ou null si la vignette par défaut est utilisée. */
  readonly coverPath: string | null;
}

/** Élément de la grille. Les chemins sont relatifs au dossier de médias. */
export interface CatalogItem {
  readonly id: string;
  readonly categoryId: string;
  readonly photoPath: string;
  readonly thumbnailPath: string;
  readonly audioPath: string;
  readonly caption: string;
  readonly createdAt: string;
  readonly missingPhoto: boolean;
  readonly missingAudio: boolean;
}

/** Fichiers préparés en attente de validation de la légende. */
export interface DraftInfo {
  readonly draftId: string;
  readonly previewUrl: string;
  readonly audioUrl: string;
}

/** Image de catégorie préparée dans les brouillons, en attente de validation. */
export interface CategoryCoverDraft {
  readonly draftId: string;
  readonly previewUrl: string;
}

/** API typée exposée au renderer par le preload. */
export interface ClickSoundApi {
  listerCategories(): Promise<Category[]>;
  creerCategorie(nom: unknown, couvertureDraftId?: unknown): Promise<Category>;
  preparerCouvertureCategorie(): Promise<CategoryCoverDraft>;
  annulerCouvertureCategorie(draftId: unknown): Promise<void>;
  modifierCouvertureCategorie(categoryId: unknown, draftId: unknown): Promise<Category>;
  supprimerCategorie(categoryId: unknown): Promise<void>;
  listerElements(categoryId: unknown): Promise<CatalogItem[]>;
  demarrerAjout(categoryId: unknown): Promise<DraftInfo>;
  validerAjout(draftId: unknown, categoryId: unknown, legende: unknown): Promise<CatalogItem>;
  annulerAjout(draftId: unknown): Promise<void>;
  modifierLegende(itemId: unknown, legende: unknown): Promise<CatalogItem>;
  supprimerElement(itemId: unknown): Promise<void>;
}

/** Déclaration globale du pont exposé dans la fenêtre du renderer. */
declare global {
  interface Window {
    readonly clickSound: ClickSoundApi;
  }
}

export {};
