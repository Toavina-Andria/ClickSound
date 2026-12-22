import { join } from 'node:path';
import { app, BrowserWindow, Menu, session } from 'electron';
import { AppError } from '../shared/errors';
import { installerIpcs } from './ipc';
import { JournalErreurs } from './logger';
import { ServiceMedia } from './media';
import {
  enregistrerProtocolePrivilégie,
  installerProtocoleMedia
} from './protocol';
import { Stockage } from './storage';

const APP_ID = 'com.clicksound.app';
const FOND = '#F4F7FB';

enregistrerProtocolePrivilégie();

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  demarrer().catch((erreur: unknown) => {
    // Dernier recours : le journal est créé ici car le stockage n'est peut-être pas prêt.
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    app.whenReady().then(() => {
      new JournalErreurs(app.getPath('userData')).ecrire(
        new AppError('STOCKAGE', `Démarrage impossible : ${message}`)
      );
      app.quit();
    });
  });
}

async function demarrer(): Promise<void> {
  app.setName('ClickSound');
  app.setAppUserModelId(APP_ID);
  Menu.setApplicationMenu(null);

  await app.whenReady();

  const dossierDonnees = app.getPath('userData');
  const journal = new JournalErreurs(dossierDonnees);
  const stockage = new Stockage(dossierDonnees);
  await stockage.initialiser();

  installerProtocoleMedia(stockage);
  installerIpcs({ stockage, media: new ServiceMedia(stockage), journal });
  securiserSession(journal);

  let fenetre: BrowserWindow | null = null;

  const creerFenetre = (): void => {
    if (fenetre !== null && !fenetre.isDestroyed()) {
      fenetre.focus();
      return;
    }

    fenetre = new BrowserWindow({
      title: 'ClickSound',
      width: 1120,
      height: 740,
      minWidth: 420,
      minHeight: 320,
      backgroundColor: FOND,
      show: false,
      icon: cheminIcone(),
      webPreferences: {
        preload: join(app.getAppPath(), 'out/preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true,
        spellcheck: false
      }
    });

    fenetre.once('ready-to-show', () => {
      fenetre?.show();
    });

    fenetre.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    fenetre.webContents.on('will-navigate', (evenement, url) => {
      if (url !== fenetre?.webContents.getURL()) {
        evenement.preventDefault();
      }
    });
    fenetre.webContents.on('will-frame-navigate', (evenement) => {
      if (evenement.url !== fenetre?.webContents.getURL()) {
        evenement.preventDefault();
      }
    });

    if (import.meta.env.PROD) {
      fenetre.webContents.on('devtools-opened', () => {
        fenetre?.webContents.closeDevTools();
      });
    }

    const urlDev = process.env['ELECTRON_RENDERER_URL'];
    if (urlDev) {
      void fenetre.loadURL(urlDev);
    } else {
      void fenetre.loadFile(join(app.getAppPath(), 'out/renderer/index.html'));
    }
  };

  app.on('second-instance', () => {
    creerFenetre();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      creerFenetre();
    }
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  process.on('unhandledRejection', (raison: unknown) => {
    journal.ecrire(raison);
  });

  creerFenetre();
}

/** CSP sans origine distante ; seules les ressources locales et le protocole média sont autorisées. */
function construireCsp(): string {
  const connexions = import.meta.env.PROD
    ? "'self'"
    : "'self' ws://localhost:* ws://127.0.0.1:*";

  return [
    "default-src 'self' clicksound-media:",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' clicksound-media:",
    "media-src 'self' clicksound-media:",
    `connect-src ${connexions}`,
    "font-src 'none'",
    "frame-src 'none'",
    "worker-src 'none'",
    "object-src 'none'",
    "manifest-src 'none'",
    "base-uri 'none'",
    "form-action 'none'"
  ].join('; ');
}

/** Vrai pour les seuls protocoles qui nécessitent une connexion réseau. */
function estUrlDistante(url: string): boolean {
  try {
    return ['http:', 'https:', 'ws:', 'wss:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function securiserSession(journal: JournalErreurs): void {
  const sec = session.defaultSession;
  const csp = construireCsp();

  sec.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp]
      }
    });
  });

  // Défense en profondeur : en release, aucune requête réseau n'est autorisée.
  if (import.meta.env.PROD) {
    sec.webRequest.onBeforeRequest((details, callback) => {
      if (estUrlDistante(details.url)) {
        journal.ecrire(new AppError('VALIDATION', `Requête réseau refusée : ${details.url}`));
        callback({ cancel: true });
        return;
      }

      callback({ cancel: false });
    });
  }

  // Aucune permission navigateur n'est nécessaire : ni caméra, ni micro, ni notifications.
  sec.setPermissionRequestHandler((_webContents, _permission, autoriser) => {
    autoriser(false);
  });
  sec.setPermissionCheckHandler(() => false);

  sec.webRequest.onBeforeRedirect((details) => {
    journal.ecrire(new AppError('VALIDATION', `Redirection détectée : ${details.url}`));
  });
}

function cheminIcone(): string {
  if (import.meta.env.PROD) {
    return join(process.resourcesPath, 'icon.ico');
  }

  return join(app.getAppPath(), 'build/icon.ico');
}

/** Empêche l'ouverture d'une URL externe par le système (mailto, liens, etc.). */
app.on('web-contents-created', (_evenement, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (evenement, url) => {
    if (!url.startsWith('clicksound-media:') && !url.startsWith('file:') && !url.startsWith('devtools:')) {
      evenement.preventDefault();
    }
  });
});
