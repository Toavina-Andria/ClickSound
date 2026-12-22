import { appendFileSync, existsSync, renameSync, statSync } from 'node:fs';
import { join } from 'node:path';

const TAILLE_MAX = 1024 * 1024;

/** Journal d'erreurs local, avec rotation simple conservant un ancien fichier. */
export class JournalErreurs {
  private readonly chemin: string;

  constructor(dossierDonnees: string) {
    this.chemin = join(dossierDonnees, 'erreurs.log');
  }

  /** Écrit une erreur dans le journal sans jamais interrompre l'application. */
  ecrire(erreur: unknown): void {
    try {
      this.rotationner();
      const date = new Date().toISOString();
      const texte = erreur instanceof Error ? (erreur.stack ?? erreur.message) : String(erreur);
      appendFileSync(this.chemin, `[${date}] ${texte}\n`, 'utf8');
    } catch {
      // Le journal est un service best-effort : une panne d'écriture ne doit pas masquer l'erreur d'origine.
    }
  }

  private rotationner(): void {
    if (!existsSync(this.chemin)) {
      return;
    }

    if (statSync(this.chemin).size < TAILLE_MAX) {
      return;
    }

    const ancien = `${this.chemin}.1`;
    if (existsSync(ancien)) {
      renameSync(`${this.chemin}.1`, `${this.chemin}.2`);
    }

    renameSync(this.chemin, ancien);
  }
}
