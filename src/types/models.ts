export interface Category {
  id: string;
  name: string;
  createdAt: number;
  /** URI de la couverture 320 px, ou null pour la vignette par défaut. */
  coverUri?: string | null;
}

export interface Item {
  id: string;
  categoryId: string;
  caption: string;
  photoUri: string;
  thumbnailUri: string;
  audioUri: string;
  createdAt: number;
}

/** Données sélectionnées dans les sélecteurs système, pas encore copiées dans l'application. */
export interface ItemDraft {
  photoUri: string;
  audioUri: string;
  audioName: string;
  caption: string;
}
