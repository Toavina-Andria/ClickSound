import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { protocol } from 'electron';
import { AppError } from '../shared/errors';
import { confinerChemin, type Stockage } from './storage';

export const SCHEMA_MEDIA = 'clicksound-media';

/** À appeler avant l'événement `ready` d'Electron. */
export function enregistrerProtocolePrivilégie(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: SCHEMA_MEDIA,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        bypassCSP: false
      }
    }
  ]);
}

/** Sert uniquement les fichiers du dossier de médias, avec prise en charge de Range. */
export function installerProtocoleMedia(stockage: Stockage): void {
  protocol.handle(SCHEMA_MEDIA, async (requete) => {
    try {
      const url = new URL(requete.url);
      if (url.host !== 'media' || (requete.method !== 'GET' && requete.method !== 'HEAD')) {
        return reponseTexte('Requête refusée', 403);
      }

      const relatif = decodeURIComponent(url.pathname.replace(/^\//, ''));
      if (relatif.length === 0) {
        return reponseTexte('Fichier introuvable', 404);
      }

      const chemin = confinerChemin(stockage.chemins.racineMedia, relatif);
      const informations = await stat(chemin);
      if (!informations.isFile()) {
        return reponseTexte('Fichier introuvable', 404);
      }

      const taille = informations.size;
      const enteteRange = requete.headers.get('range');
      const plage = enteteRange === null ? null : analyserPlage(enteteRange, taille);

      if (plage === 'invalide') {
        return new Response(null, {
          status: 416,
          headers: {
            'Accept-Ranges': 'bytes',
            'Content-Range': `bytes */${taille}`
          }
        });
      }

      const debut = plage?.debut ?? 0;
      const fin = plage?.fin ?? taille - 1;
      const enTete = {
        'Content-Type': typeMime(chemin),
        'Content-Length': String(fin - debut + 1),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
        ...(plage ? { 'Content-Range': `bytes ${debut}-${fin}/${taille}` } : {})
      };

      if (requete.method === 'HEAD') {
        return new Response(null, { status: plage ? 206 : 200, headers: enTete });
      }

      const flux = Readable.toWeb(
        createReadStream(chemin, { start: debut, end: fin })
      ) as unknown as BodyInit;

      return new Response(flux, { status: plage ? 206 : 200, headers: enTete });
    } catch (erreur) {
      if (erreur instanceof AppError && erreur.code === 'VALIDATION') {
        return reponseTexte('Chemin refusé', 403);
      }

      return reponseTexte('Fichier introuvable', 404);
    }
  });
}

/** Analyse une plage simple `bytes=start-end`; refuse les plages multiples. */
export function analyserPlage(
  valeur: string,
  taille: number
): { debut: number; fin: number } | 'invalide' {
  const correspondance = /^bytes=(\d*)-(\d*)$/.exec(valeur.trim());
  if (!correspondance || taille <= 0) {
    return 'invalide';
  }

  const debutTexte = correspondance[1] ?? '';
  const finTexte = correspondance[2] ?? '';

  if (debutTexte.length === 0 && finTexte.length === 0) {
    return 'invalide';
  }

  let debut: number;
  let fin: number;

  if (debutTexte.length === 0) {
    fin = Number.parseInt(finTexte, 10);
    debut = Math.max(0, taille - fin);
    fin = taille - 1;
  } else {
    debut = Number.parseInt(debutTexte, 10);
    fin = finTexte.length === 0 ? taille - 1 : Number.parseInt(finTexte, 10);
  }

  if (!Number.isSafeInteger(debut) || !Number.isSafeInteger(fin)) {
    return 'invalide';
  }

  if (debut < 0 || debut >= taille || fin < debut) {
    return 'invalide';
  }

  return { debut, fin: Math.min(fin, taille - 1) };
}

function reponseTexte(texte: string, statut: number): Response {
  return new Response(texte, {
    status: statut,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

function typeMime(chemin: string): string {
  switch (chemin.slice(chemin.lastIndexOf('.')).toLowerCase()) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.mp3':
      return 'audio/mpeg';
    case '.m4a':
      return 'audio/mp4';
    case '.aac':
      return 'audio/aac';
    case '.wav':
      return 'audio/wav';
    case '.ogg':
    case '.oga':
      return 'audio/ogg';
    case '.opus':
      return 'audio/ogg';
    case '.flac':
      return 'audio/flac';
    default:
      return 'application/octet-stream';
  }
}

/** Joint un chemin relatif sous la racine média (utilisé par les tests). */
export function cheminDepuisMedia(root: string, relatif: string): string {
  return join(root, relatif);
}
