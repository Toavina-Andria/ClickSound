import * as DocumentPicker from 'expo-document-picker';

export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
}

/**
 * Les deux sélecteurs utilisent le SAF Android (aucune permission de stockage,
 * ni caméra, ni micro). L'annulation renvoie null sans créer le moindre fichier.
 */
export async function pickPhoto(): Promise<PickedFile | null> {
  return pickFile('image/*');
}

export async function pickAudio(): Promise<PickedFile | null> {
  return pickFile('audio/*');
}

async function pickFile(type: string): Promise<PickedFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type,
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || result.assets.length === 0) {
    return null;
  }
  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.name ?? '',
    mimeType: asset.mimeType ?? '',
  };
}
