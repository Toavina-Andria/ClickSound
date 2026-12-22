import { Directory, File, Paths } from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import { TEXTS } from '../constants/texts';
import type { Item } from '../types/models';
import { createId } from '../utils/helpers';
import { validateAudioFile } from './audioController';

const PHOTO_MAX_SIZE = 1600; // Valeur documentée dans le README (compromis qualité / mémoire).
const THUMB_MAX_SIZE = 320;
const COVER_SIZE = 320;
const PHOTO_QUALITY = 0.82;
const THUMB_QUALITY = 0.7;

let directoriesReady = false;

function root(): Directory {
  return new Directory(Paths.document, 'clicksound-media');
}

function photosDirectory(): Directory {
  return new Directory(root(), 'photos');
}

function thumbnailsDirectory(): Directory {
  return new Directory(root(), 'thumbnails');
}

function audioDirectory(): Directory {
  return new Directory(root(), 'audio');
}

function coversDirectory(): Directory {
  return new Directory(root(), 'covers');
}

function ensureDirectories(): void {
  if (directoriesReady) {
    return;
  }
  for (const directory of [
    root(),
    photosDirectory(),
    thumbnailsDirectory(),
    audioDirectory(),
    coversDirectory(),
  ]) {
    if (!directory.exists) {
      directory.create();
    }
  }
  directoriesReady = true;
}

function discard(file: File): void {
  try {
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Nettoyage best-effort : un fichier déjà supprimé ne doit pas bloquer l'annulation.
  }
}

function audioExtension(name: string): string {
  const match = /\.[a-z0-9]{1,4}$/i.exec(name);
  return match ? match[0].toLowerCase() : '.m4a';
}

export interface ImportedMedia {
  photoUri: string;
  thumbnailUri: string;
  audioUri: string;
}

/** Importe les deux fichiers en une seule transaction applicative, avec nettoyage complet. */
export async function importMediaFiles(
  photoSourceUri: string,
  audioSourceUri: string,
  audioName: string,
): Promise<ImportedMedia> {
  ensureDirectories();

  if (Paths.availableDiskSpace < 20 * 1024 * 1024) {
    throw new Error(TEXTS.errorStorage);
  }

  const id = createId();
  const pickedPhoto = new File(Paths.cache, `clicksound-pick-${id}.img`);
  const pickedAudio = new File(Paths.cache, `clicksound-pick-${id}.audio`);
  const photo = new File(photosDirectory(), `${id}.jpg`);
  const thumbnail = new File(thumbnailsDirectory(), `${id}.jpg`);
  const audio = new File(audioDirectory(), `${id}${audioExtension(audioName)}`);
  const temporaryFiles: File[] = [pickedPhoto, pickedAudio];
  let phase: 'photo' | 'audio' = 'photo';

  try {
    await new File(photoSourceUri).copy(pickedPhoto);
    const photoContext = ImageManipulator.ImageManipulator.manipulate(pickedPhoto.uri, {
      maxWidth: PHOTO_MAX_SIZE,
      maxHeight: PHOTO_MAX_SIZE,
    });
    const photoRef = await photoContext.renderAsync();
    const resizedPhoto = await photoRef.saveAsync({
      format: ImageManipulator.SaveFormat.JPEG,
      compress: PHOTO_QUALITY,
    });
    temporaryFiles.push(new File(resizedPhoto.uri));

    const thumbnailContext = ImageManipulator.ImageManipulator.manipulate(resizedPhoto.uri, {
      maxWidth: THUMB_MAX_SIZE,
      maxHeight: THUMB_MAX_SIZE,
    });
    const thumbnailRef = await thumbnailContext.renderAsync();
    const resizedThumb = await thumbnailRef.saveAsync({
      format: ImageManipulator.SaveFormat.JPEG,
      compress: THUMB_QUALITY,
    });
    temporaryFiles.push(new File(resizedThumb.uri));

    await new File(resizedPhoto.uri).copy(photo);
    await new File(resizedThumb.uri).copy(thumbnail);

    // Le son est copié tel quel, sans limite de durée ni de taille.
    phase = 'audio';
    await new File(audioSourceUri).copy(pickedAudio);
    await validateAudioFile(pickedAudio.uri);
    await pickedAudio.copy(audio);

    return { photoUri: photo.uri, thumbnailUri: thumbnail.uri, audioUri: audio.uri };
  } catch (error) {
    discard(photo);
    discard(thumbnail);
    discard(audio);
    if (error instanceof Error && error.message === TEXTS.errorStorage) {
      throw error;
    }
    throw new Error(phase === 'audio' ? TEXTS.errorAudioRead : TEXTS.errorPhotoRead);
  } finally {
    for (const temporary of temporaryFiles) {
      discard(temporary);
    }
  }
}

/** Importe une image locale comme couverture de catégorie (320 px, JPEG). */
export async function importCategoryCover(sourceUri: string): Promise<string> {
  ensureDirectories();

  if (Paths.availableDiskSpace < 20 * 1024 * 1024) {
    throw new Error(TEXTS.errorStorage);
  }

  const id = createId();
  const picked = new File(Paths.cache, `clicksound-cover-pick-${id}.img`);
  const cover = new File(coversDirectory(), `${id}.jpg`);
  const temporaryFiles: File[] = [picked];

  try {
    await new File(sourceUri).copy(picked);
    const context = ImageManipulator.ImageManipulator.manipulate(picked.uri, {
      maxWidth: COVER_SIZE,
      maxHeight: COVER_SIZE,
    });
    const reference = await context.renderAsync();
    const resized = await reference.saveAsync({
      format: ImageManipulator.SaveFormat.JPEG,
      compress: THUMB_QUALITY,
    });
    const resizedFile = new File(resized.uri);
    temporaryFiles.push(resizedFile);
    await resizedFile.copy(cover);
    return cover.uri;
  } catch {
    discard(cover);
    throw new Error(TEXTS.errorPhotoRead);
  } finally {
    for (const temporary of temporaryFiles) {
      discard(temporary);
    }
  }
}

export function fileExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

function deleteUri(uri: string): boolean {
  try {
    const fichier = new File(uri);
    if (fichier.exists) {
      fichier.delete();
    }
    return true;
  } catch {
    return false;
  }
}

/** Supprime les fichiers de plusieurs éléments et signale tout échec. */
export function deleteFilesForItems(items: Item[]): boolean {
  let succes = true;
  for (const item of items) {
    for (const uri of [item.photoUri, item.thumbnailUri, item.audioUri]) {
      succes = deleteUri(uri) && succes;
    }
  }
  return succes;
}

/** Supprime une couverture facultative et signale tout échec. */
export function deleteCategoryCover(uri: string | null | undefined): boolean {
  return uri === null || uri === undefined ? true : deleteUri(uri);
}

export function deleteFilesForItem(item: Item): void {
  deleteFilesForItems([item]);
}

/** Utilisé au démarrage pour supprimer d'éventuels fichiers restés orphelins. */
export function deleteOrphanFiles(uris: string[]): void {
  for (const uri of uris) {
    discard(new File(uri));
  }
}

export function listStoredUris(): string[] {
  ensureDirectories();
  const uris: string[] = [];
  for (const directory of [
    photosDirectory(),
    thumbnailsDirectory(),
    audioDirectory(),
    coversDirectory(),
  ]) {
    for (const entry of directory.list()) {
      if (entry instanceof File) {
        uris.push(entry.uri);
      }
    }
  }
  return uris;
}
