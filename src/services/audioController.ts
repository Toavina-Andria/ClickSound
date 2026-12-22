import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { File } from 'expo-file-system';
import { TEXTS } from '../constants/texts';

type HighlightListener = (itemId: string | null) => void;
type ErrorHandler = (message: string) => void;

/**
 * Un seul lecteur pour toute l'application : on remplace la source au lieu d'en créer
 * un par appui, ce qui évite les fuites et garantit qu'un seul son joue à la fois.
 */
class AudioController {
  private player: AudioPlayer | null = null;
  private statusSubscription: { remove: () => void } | null = null;
  private highlightListeners = new Set<HighlightListener>();
  private errorHandler: ErrorHandler | null = null;
  private currentId: string | null = null;
  private generation = 0;

  setErrorHandler(handler: ErrorHandler): void {
    this.errorHandler = handler;
  }

  subscribe(listener: HighlightListener): () => void {
    this.highlightListeners.add(listener);
    listener(this.currentId);
    return () => {
      this.highlightListeners.delete(listener);
    };
  }

  async play(itemId: string, uri: string): Promise<void> {
    if (!new File(uri).exists) {
      throw new Error(TEXTS.errorAudioRead);
    }

    if (!this.player) {
      this.player = createAudioPlayer();
      this.statusSubscription = this.player.addListener('playbackStatusUpdate', (status) => {
        // Les statuts d'une lecture précédente sont ignorés grâce au numéro de génération.
        if (status.error) {
          this.clearCurrent();
          this.errorHandler?.(TEXTS.errorAudioPlay);
          return;
        }
        if (status.didJustFinish) {
          this.clearCurrent();
        }
      });
    } else {
      this.player.pause();
    }

    const myGeneration = ++this.generation;
    this.player.replace({ uri });
    await this.player.seekTo(0);

    if (myGeneration !== this.generation) {
      return;
    }

    this.currentId = itemId;
    this.emit();
    try {
      this.player.play();
    } catch {
      this.clearCurrent();
      throw new Error(TEXTS.errorAudioPlay);
    }
  }

  stop(): void {
    this.generation += 1;
    this.player?.pause();
    this.clearCurrent();
  }

  dispose(): void {
    this.stop();
    this.statusSubscription?.remove();
    this.statusSubscription = null;
    try {
      this.player?.remove();
    } catch {
      // Le lecteur a déjà été libéré par le système : rien à faire.
    }
    this.player = null;
    this.highlightListeners.clear();
    this.errorHandler = null;
  }

  private clearCurrent(): void {
    if (this.currentId !== null) {
      this.currentId = null;
      this.emit();
    }
  }

  private emit(): void {
    for (const listener of this.highlightListeners) {
      listener(this.currentId);
    }
  }
}

export const audioController = new AudioController();

/** Vérifie à l'import que le format est réellement décodable par la plateforme. */
export function validateAudioFile(uri: string): Promise<void> {
  const player = createAudioPlayer({ uri });

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    let subscription: { remove: () => void } | null = null;
    const timeout = setTimeout(() => finish(new Error(TEXTS.errorAudioRead)), 10_000);

    const finish = (error?: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      subscription?.remove();
      try {
        player.remove();
      } catch {
        // Lecture déjà terminée : la ressource native est déjà libérée.
      }
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };

    subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (status.error) {
        finish(new Error(TEXTS.errorAudioRead));
      } else if (status.isLoaded && status.duration > 0) {
        finish();
      }
    });
  });
}
