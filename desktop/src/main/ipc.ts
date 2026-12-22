import {
  BrowserWindow,
  dialog,
  ipcMain,
  type IpcMainInvokeEvent,
  type OpenDialogOptions
} from 'electron';
import { AppError, serializeError } from '../shared/errors';
import { IPC } from '../shared/ipc';
import { urlAudioBrouillon, urlVignetteBrouillon } from '../shared/media-url';
import {
  validerId,
  verifierExtension,
  EXTENSIONS_AUDIO,
  EXTENSIONS_PHOTO
} from '../shared/validation';
import type { CategoryCoverDraft, DraftInfo } from '../shared/types';
import type { JournalErreurs } from './logger';
import type { ServiceMedia } from './media';
import type { Stockage } from './storage';

type Gestionnaire = (evenement: IpcMainInvokeEvent, ...args: unknown[]) => Promise<unknown>;

interface DependancesIpcs {
  readonly stockage: Stockage;
  readonly media: ServiceMedia;
  readonly journal: JournalErreurs;
}

/** Enregistre tous les handlers IPC avec validation systématique des entrées. */
export function installerIpcs(dependances: DependancesIpcs): void {
  const { stockage, media, journal } = dependances;

  enregistrer(IPC.LISTER_CATEGORIES, async () => stockage.listerCategories(), journal);

  enregistrer(
    IPC.CREER_CATEGORY,
    async (_evenement, nom, couvertureDraftId) => {
      if (couvertureDraftId === undefined || couvertureDraftId === null) {
        return stockage.creerCategorie(nom);
      }

      const identifiant = validerId(couvertureDraftId, 'Identifiant de couverture');
      try {
        const categorie = await stockage.creerCategorie(nom, identifiant);
        await media.nettoyer(identifiant);
        return categorie;
      } catch (erreur) {
        await media.nettoyer(identifiant).catch(() => undefined);
        throw erreur;
      }
    },
    journal
  );

  enregistrer(
    IPC.PREPARER_COUVERTURE,
    async (evenement) => {
      const fenetre = BrowserWindow.fromWebContents(evenement.sender) ?? undefined;
      const image = await choisirFichier(fenetre, {
        title: 'Choisir une image de catégorie',
        buttonLabel: 'Choisir',
        filters: [
          {
            name: 'Images (JPEG, PNG, WebP)',
            extensions: ['jpg', 'jpeg', 'png', 'webp']
          }
        ],
        properties: ['openFile']
      });

      if (image.canceled || image.filePaths.length === 0) {
        throw new AppError('ANNULATION', 'Choix de l’image annulé.');
      }

      const cheminImage = image.filePaths[0];
      if (cheminImage === undefined) {
        throw new AppError('ANNULATION', 'Choix de l’image annulé.');
      }

      const draftId = await media.preparerCouverture(cheminImage);
      return {
        draftId,
        previewUrl: urlVignetteBrouillon(draftId)
      } satisfies CategoryCoverDraft;
    },
    journal
  );

  enregistrer(
    IPC.ANNULER_COUVERTURE,
    async (_evenement, draftId) => media.nettoyer(validerId(draftId, 'Identifiant de couverture')),
    journal
  );

  enregistrer(
    IPC.MODIFIER_COUVERTURE,
    async (_evenement, categoryId, draftId) => {
      validerId(categoryId, 'Identifiant de catégorie');
      const identifiant = validerId(draftId, 'Identifiant de couverture');
      try {
        const categorie = await stockage.modifierCouvertureCategorie(categoryId, identifiant);
        await media.nettoyer(identifiant);
        return categorie;
      } catch (erreur) {
        await media.nettoyer(identifiant).catch(() => undefined);
        throw erreur;
      }
    },
    journal
  );

  enregistrer(
    IPC.SUPPRIMER_CATEGORY,
    async (_evenement, categoryId) => stockage.supprimerCategorie(categoryId),
    journal
  );

  enregistrer(
    IPC.LISTER_ELEMENTS,
    async (_evenement, categoryId) => stockage.listerElements(categoryId),
    journal
  );

  enregistrer(
    IPC.DEMARRER_AJOUT,
    async (evenement, categoryId) => {
      validerId(categoryId, 'Identifiant de catégorie');
      const fenetre = BrowserWindow.fromWebContents(evenement.sender) ?? undefined;

      const photo = await choisirFichier(fenetre, {
        title: 'Choisir une photo',
        buttonLabel: 'Choisir',
        filters: [
          {
            name: 'Images (JPEG, PNG, WebP)',
            extensions: ['jpg', 'jpeg', 'png', 'webp']
          }
        ],
        properties: ['openFile']
      });

      if (photo.canceled || photo.filePaths.length === 0) {
        throw new AppError('ANNULATION', 'Ajout annulé.');
      }

      const cheminPhoto = photo.filePaths[0];
      if (cheminPhoto === undefined) {
        throw new AppError('ANNULATION', 'Ajout annulé.');
      }

      verifierExtension(cheminPhoto, EXTENSIONS_PHOTO);

      const audio = await choisirFichier(fenetre, {
        title: 'Choisir un son',
        buttonLabel: 'Choisir',
        filters: [
          {
            name: 'Fichiers audio (MP3, M4A, AAC, WAV, OGG, Opus, FLAC)',
            extensions: ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac']
          }
        ],
        properties: ['openFile']
      });

      if (audio.canceled || audio.filePaths.length === 0) {
        throw new AppError('ANNULATION', 'Ajout annulé.');
      }

      const cheminAudio = audio.filePaths[0];
      if (cheminAudio === undefined) {
        throw new AppError('ANNULATION', 'Ajout annulé.');
      }

      verifierExtension(cheminAudio, EXTENSIONS_AUDIO);
      const brouillon = await media.preparerBrouillon(cheminPhoto, cheminAudio);

      return {
        draftId: brouillon.draftId,
        previewUrl: urlVignetteBrouillon(brouillon.draftId),
        audioUrl: urlAudioBrouillon(brouillon.draftId, brouillon.extensionAudio)
      } satisfies DraftInfo;
    },
    journal
  );

  enregistrer(
    IPC.VALIDER_AJOUT,
    async (_evenement, draftId, categoryId, legende) => {
      const identifiantBrouillon = validerId(draftId, 'Identifiant de brouillon');
      const brouillonValide = {
        draftId: identifiantBrouillon,
        extensionAudio: await extensionAudioDuBrouillon(identifiantBrouillon, media)
      };

      try {
        const element = await stockage.ajouterElement(categoryId, brouillonValide, legende);
        await media.nettoyer(identifiantBrouillon);
        return element;
      } catch (erreur) {
        await media.nettoyer(identifiantBrouillon).catch(() => undefined);
        throw erreur;
      }
    },
    journal
  );

  enregistrer(
    IPC.ANNULER_AJOUT,
    async (_evenement, draftId) => {
      await media.nettoyer(validerId(draftId, 'Identifiant de brouillon'));
    },
    journal
  );

  enregistrer(
    IPC.MODIFIER_LEGENDE,
    async (_evenement, itemId, legende) => stockage.modifierLegende(itemId, legende),
    journal
  );

  enregistrer(
    IPC.SUPPRIMER_ELEMENT,
    async (_evenement, itemId) => stockage.supprimerElement(itemId),
    journal
  );
}

/** Ouvre une boîte de dialogue native, modale si une fenêtre est disponible. */
async function choisirFichier(
  fenetre: BrowserWindow | undefined,
  options: OpenDialogOptions
): Promise<{ canceled: boolean; filePaths: string[] }> {
  return fenetre === undefined
    ? dialog.showOpenDialog(options)
    : dialog.showOpenDialog(fenetre, options);
}

/** Dérive l'extension du son à partir des fichiers réellement présents dans le brouillon. */
async function extensionAudioDuBrouillon(draftId: string, media: ServiceMedia): Promise<string> {
  const extension = await media.trouverExtensionAudio(draftId);
  if (extension === null) {
    throw new AppError('INTROUVABLE', 'Le brouillon audio a expiré. Recommencez l’ajout.');
  }

  return extension;
}

/** Wrapping commun : journalisation et sérialisation contrôlée des erreurs. */
function enregistrer(canal: string, gestionnaire: Gestionnaire, journal: JournalErreurs): void {
  ipcMain.handle(canal, async (evenement, ...args) => {
    try {
      return await gestionnaire(evenement, ...args);
    } catch (erreur) {
      if (!(erreur instanceof AppError) || erreur.code !== 'ANNULATION') {
        journal.ecrire(erreur);
      }

      throw serializeError(erreur);
    }
  });
}
