import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AppError } from '../src/shared/errors';
import { urlAudioBrouillon, urlVignetteBrouillon } from '../src/shared/media-url';
import { analyserPlage } from '../src/main/protocol';
import { confinerChemin, creerCheminsDonnees } from '../src/main/storage';

describe('Protocole média privé', () => {
  it('confine les chemins au dossier de médias', async () => {
    const racine = await mkdtemp(join(tmpdir(), 'clicksound-protocol-'));
    try {
      const chemin = confinerChemin(racine, 'photos/chat.jpg');
      expect(chemin).toBe(join(racine, 'photos/chat.jpg'));

      expect(() => confinerChemin(racine, '../secret.txt')).toThrow(AppError);
      expect(() => confinerChemin(racine, 'photos/../../secret.txt')).toThrow(AppError);
      expect(() => confinerChemin(racine, 'photos/fichier\u0000.txt')).toThrow(AppError);
    } finally {
      await rm(racine, { recursive: true, force: true });
    }
  });

  it('analyse une requête Range simple et refuse les plages invalides', () => {
    expect(analyserPlage('bytes=0-99', 1000)).toEqual({ debut: 0, fin: 99 });
    expect(analyserPlage('bytes=900-', 1000)).toEqual({ debut: 900, fin: 999 });
    expect(analyserPlage('bytes=-100', 1000)).toEqual({ debut: 900, fin: 999 });
    expect(analyserPlage('bytes=0-1999', 1000)).toEqual({ debut: 0, fin: 999 });
    expect(analyserPlage('bytes=1000-1001', 1000)).toBe('invalide');
    expect(analyserPlage('bytes=0-1,2-3', 1000)).toBe('invalide');
  });

  it('résout les URL de brouillon vers le dossier temporaire, pas vers les médias validés', () => {
    const id = '44444444-4444-4444-8444-444444444444';
    const audio = urlAudioBrouillon(id, '.flac');
    const vignette = urlVignetteBrouillon(id);

    expect(audio).toBe(`clicksound-media://media/.brouillons/audios/${id}.flac`);
    expect(vignette).toBe(`clicksound-media://media/.brouillons/vignettes/${id}.jpg`);

    const chemins = creerCheminsDonnees('/donnees');
    const relatif = decodeURIComponent(new URL(audio).pathname.replace(/^\//, ''));
    expect(confinerChemin(chemins.racineMedia, relatif)).toBe(
      join(chemins.dossierBrouillons, 'audios', `${id}.flac`)
    );
  });

  it('ne dépend d’aucun fichier réseau ou externe', async () => {
    const racine = await mkdtemp(join(tmpdir(), 'clicksound-protocol-'));
    try {
      const fichier = join(racine, 'audio.mp3');
      await writeFile(fichier, 'audio local');
      expect(confinerChemin(racine, 'audio.mp3')).toBe(fichier);
    } finally {
      await rm(racine, { recursive: true, force: true });
    }
  });
});
