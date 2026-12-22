import { contextBridge, ipcRenderer } from 'electron';
import { deserializeError } from '../shared/errors';
import { IPC } from '../shared/ipc';
import type { ClickSoundApi } from '../shared/types';

/** Unique pont entre le renderer isolé et le main. Aucun objet Electron brut n'est exposé. */
async function appeler<T>(canal: string, ...args: unknown[]): Promise<T> {
  try {
    return (await ipcRenderer.invoke(canal, ...args)) as T;
  } catch (erreur) {
    throw deserializeError(erreur);
  }
}

const api: ClickSoundApi = {
  listerCategories: () => appeler(IPC.LISTER_CATEGORIES),
  creerCategorie: (nom, couvertureDraftId) =>
    appeler(IPC.CREER_CATEGORY, nom, couvertureDraftId),
  preparerCouvertureCategorie: () => appeler(IPC.PREPARER_COUVERTURE),
  annulerCouvertureCategorie: (draftId) => appeler(IPC.ANNULER_COUVERTURE, draftId),
  modifierCouvertureCategorie: (categoryId, draftId) =>
    appeler(IPC.MODIFIER_COUVERTURE, categoryId, draftId),
  supprimerCategorie: (categoryId) => appeler(IPC.SUPPRIMER_CATEGORY, categoryId),
  listerElements: (categoryId) => appeler(IPC.LISTER_ELEMENTS, categoryId),
  demarrerAjout: (categoryId) => appeler(IPC.DEMARRER_AJOUT, categoryId),
  validerAjout: (draftId, categoryId, legende) =>
    appeler(IPC.VALIDER_AJOUT, draftId, categoryId, legende),
  annulerAjout: (draftId) => appeler(IPC.ANNULER_AJOUT, draftId),
  modifierLegende: (itemId, legende) => appeler(IPC.MODIFIER_LEGENDE, itemId, legende),
  supprimerElement: (itemId) => appeler(IPC.SUPPRIMER_ELEMENT, itemId)
};

contextBridge.exposeInMainWorld('clickSound', api);
