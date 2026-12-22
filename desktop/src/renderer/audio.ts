/** Lecteur unique réutilisé pour toutes les photos : un seul son à la fois. */
export class LecteurAudio {
  private readonly element: HTMLAudioElement;
  private identifiantActif: string | null = null;
  private generation = 0;
  private readonly surChangement: (identifiant: string | null) => void;
  private readonly surErreur: () => void;

  constructor(
    surChangement: (identifiant: string | null) => void,
    surErreur: () => void
  ) {
    this.surChangement = surChangement;
    this.surErreur = surErreur;
    this.element = new Audio();
    this.element.preload = 'none';

    this.element.addEventListener('ended', () => this.terminer());
    this.element.addEventListener('error', () => {
      if (this.identifiantActif !== null) {
        this.terminer();
        this.surErreur();
      }
    });
  }

  /** Identifiant de l'élément en cours de lecture, ou null. */
  get actif(): string | null {
    return this.identifiantActif;
  }

  /** Lance ou relance un son ; arrête immédiatement le précédent. */
  async lire(identifiant: string, url: string): Promise<void> {
    const generationCourante = ++this.generation;

    this.element.pause();
    this.element.removeAttribute('src');
    this.element.load();
    this.identifiantActif = null;
    this.surChangement(null);

    this.element.src = url;

    try {
      await this.element.play();
      if (generationCourante !== this.generation) {
        return;
      }

      this.identifiantActif = identifiant;
      this.surChangement(identifiant);
    } catch {
      if (generationCourante === this.generation) {
        this.identifiantActif = null;
        this.surChangement(null);
        this.surErreur();
      }
    }
  }

  /** Arrête la lecture et libère la ressource audio. */
  arreter(): void {
    this.generation += 1;
    this.element.pause();
    this.element.removeAttribute('src');
    this.element.load();
    this.identifiantActif = null;
    this.surChangement(null);
  }

  private terminer(): void {
    this.generation += 1;
    this.identifiantActif = null;
    this.surChangement(null);
  }
}

/** Vérifie à l'import que le moteur audio de Chromium sait lire le fichier. */
export function verifierLisibiliteAudio(url: string, delaiMs = 15_000): Promise<boolean> {
  return new Promise((resoudre) => {
    const son = new Audio();
    let termine = false;

    const finir = (resultat: boolean): void => {
      if (termine) {
        return;
      }

      termine = true;
      window.clearTimeout(temporisation);
      son.removeEventListener('loadedmetadata', reussi);
      son.removeEventListener('error', echoue);
      son.removeAttribute('src');
      son.load();
      resoudre(resultat);
    };

    const reussi = (): void => finir(true);
    const echoue = (): void => finir(false);
    const temporisation = window.setTimeout(() => finir(false), delaiMs);

    son.preload = 'metadata';
    son.addEventListener('loadedmetadata', reussi);
    son.addEventListener('error', echoue);
    son.src = url;
  });
}
