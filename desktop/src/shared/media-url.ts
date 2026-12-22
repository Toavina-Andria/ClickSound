/** Construit une URL du protocole privé, uniquement à partir d'un chemin relatif connu. */
export function urlMedia(cheminRelatif: string): string {
  const chemin = cheminRelatif
    .split('/')
    .map((partie) => encodeURIComponent(partie))
    .join('/');

  return `clicksound-media://media/${chemin}`;
}

/** Aperçu d'une photo en cours d'ajout (fichier encore dans le dossier des brouillons). */
export function urlVignetteBrouillon(draftId: string): string {
  return urlMedia(`.brouillons/vignettes/${draftId}.jpg`);
}

/** Son d'un brouillon, avant sa validation définitive dans le catalogue. */
export function urlAudioBrouillon(draftId: string, extensionAudio: string): string {
  return urlMedia(`.brouillons/audios/${draftId}${extensionAudio}`);
}
