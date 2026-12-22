/** Canaux IPC uniques : le contrat est défini ici, pas dans les composants. */
export const IPC = {
  LISTER_CATEGORIES: 'clicksound:categories:list',
  CREER_CATEGORY: 'clicksound:categories:create',
  PREPARER_COUVERTURE: 'clicksound:categories:prepareCover',
  ANNULER_COUVERTURE: 'clicksound:categories:cancelCover',
  MODIFIER_COUVERTURE: 'clicksound:categories:updateCover',
  SUPPRIMER_CATEGORY: 'clicksound:categories:delete',
  LISTER_ELEMENTS: 'clicksound:items:list',
  DEMARRER_AJOUT: 'clicksound:items:beginAdd',
  VALIDER_AJOUT: 'clicksound:items:commitAdd',
  ANNULER_AJOUT: 'clicksound:items:cancelAdd',
  MODIFIER_LEGENDE: 'clicksound:items:updateCaption',
  SUPPRIMER_ELEMENT: 'clicksound:items:delete'
} as const;

export type IpcChannel = (typeof IPC)[keyof typeof IPC];
