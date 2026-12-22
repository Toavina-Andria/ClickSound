import { useSQLiteContext } from 'expo-sqlite';
import { Image } from 'expo-image';
import { File } from 'expo-file-system';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, LAYOUT } from '../constants/theme';
import { TEXTS } from '../constants/texts';
import { insertItem } from '../services/database';
import { importMediaFiles } from '../services/mediaFiles';
import { pickAudio, pickPhoto, type PickedFile } from '../services/mediaPicker';
import type { ItemDraft } from '../types/models';
import { createId, toUserMessage } from '../utils/helpers';

type Step = 'photo' | 'sound' | 'caption' | 'saving';

interface Props {
  visible: boolean;
  categoryId: string;
  onClose: () => void;
  onCreated: () => void;
}

function discard(uri: string | undefined): void {
  if (!uri) {
    return;
  }
  try {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Le sélecteur a déjà supprimé sa copie temporaire.
  }
}

/** Assistant en trois étapes : rien n'est copié dans l'application avant la validation finale. */
export function AddItemFlow({ visible, categoryId, onClose, onCreated }: Props) {
  const db = useSQLiteContext();
  const [step, setStep] = useState<Step>('photo');
  const [draft, setDraft] = useState<ItemDraft>({
    photoUri: '',
    audioUri: '',
    audioName: '',
    caption: '',
  });

  const resetAndClose = (): void => {
    discard(draft.photoUri);
    discard(draft.audioUri);
    setDraft({ photoUri: '', audioUri: '', audioName: '', caption: '' });
    setStep('photo');
    onClose();
  };

  const choosePhoto = async (): Promise<void> => {
    const picked: PickedFile | null = await pickPhoto();
    if (!picked) {
      return;
    }
    setDraft((current) => {
      discard(current.photoUri);
      return { ...current, photoUri: picked.uri };
    });
    setStep('sound');
  };

  const chooseSound = async (): Promise<void> => {
    const picked: PickedFile | null = await pickAudio();
    if (!picked) {
      return;
    }
    setDraft((current) => {
      discard(current.audioUri);
      return { ...current, audioUri: picked.uri, audioName: picked.name };
    });
    setStep('caption');
  };

  const save = async (): Promise<void> => {
    setStep('saving');
    try {
      const media = await importMediaFiles(draft.photoUri, draft.audioUri, draft.audioName);
      await insertItem(db, {
        id: createId(),
        categoryId,
        caption: draft.caption,
        ...media,
        createdAt: Date.now(),
      });
      discard(draft.photoUri);
      discard(draft.audioUri);
      setDraft({ photoUri: '', audioUri: '', audioName: '', caption: '' });
      setStep('photo');
      onCreated();
      onClose();
    } catch (error) {
      setStep('caption');
      Alert.alert(TEXTS.errorTitle, toUserMessage(error, TEXTS.errorSave));
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={resetAndClose}
      statusBarTranslucent
    >
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>{TEXTS.addTitle}</Text>
          <Pressable style={styles.close} onPress={resetAndClose} accessibilityLabel={TEXTS.cancel}>
            <Text style={styles.closeText}>✕</Text>
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.steps}>
            {TEXTS.photoStep} › {TEXTS.soundStep} › {TEXTS.captionStep}
          </Text>

          {step === 'photo' ? (
            <View style={styles.step}>
              <Text style={styles.hint}>{TEXTS.choosePhoto}</Text>
              <Pressable style={styles.primaryButton} onPress={choosePhoto}>
                <Text style={styles.primaryButtonText}>{TEXTS.choosePhoto}</Text>
              </Pressable>
            </View>
          ) : null}

          {step === 'sound' ? (
            <View style={styles.step}>
              <Image source={{ uri: draft.photoUri }} style={styles.preview} contentFit="cover" />
              <Text style={styles.hint}>{TEXTS.photoSelected}</Text>
              <Pressable style={styles.primaryButton} onPress={chooseSound}>
                <Text style={styles.primaryButtonText}>{TEXTS.chooseSound}</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => setStep('photo')}>
                <Text style={styles.secondaryButtonText}>{TEXTS.back}</Text>
              </Pressable>
            </View>
          ) : null}

          {step === 'caption' ? (
            <View style={styles.step}>
              <Image source={{ uri: draft.photoUri }} style={styles.preview} contentFit="cover" />
              <Text style={styles.hint}>{TEXTS.soundSelected}</Text>
              <TextInput
                style={styles.input}
                value={draft.caption}
                onChangeText={(text) => setDraft((current) => ({ ...current, caption: text }))}
                placeholder={TEXTS.captionPlaceholder}
                placeholderTextColor={COLORS.muted}
                maxLength={120}
                multiline
              />
              <Pressable style={styles.primaryButton} onPress={save}>
                <Text style={styles.primaryButtonText}>{TEXTS.save}</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => setStep('sound')}>
                <Text style={styles.secondaryButtonText}>{TEXTS.back}</Text>
              </Pressable>
            </View>
          ) : null}

          {step === 'saving' ? (
            <View style={styles.step}>
              <ActivityIndicator color={COLORS.primary} size="large" />
              <Text style={styles.hint}>{TEXTS.loading}</Text>
            </View>
          ) : null}
        </ScrollView>

        <Pressable style={styles.cancelButton} onPress={resetAndClose}>
          <Text style={styles.secondaryButtonText}>{TEXTS.cancel}</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: LAYOUT.padding,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  close: {
    minWidth: LAYOUT.touchTarget,
    minHeight: LAYOUT.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontSize: 20,
    color: COLORS.muted,
  },
  content: {
    padding: LAYOUT.padding,
  },
  steps: {
    color: COLORS.muted,
    fontWeight: '600',
    marginBottom: 20,
  },
  step: {
    gap: LAYOUT.gap,
    alignItems: 'stretch',
  },
  hint: {
    color: COLORS.text,
    fontSize: 16,
  },
  preview: {
    width: '100%',
    height: 220,
    borderRadius: LAYOUT.radius,
    backgroundColor: COLORS.border,
  },
  input: {
    minHeight: 88,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    color: COLORS.text,
    backgroundColor: COLORS.surface,
    textAlignVertical: 'top',
  },
  primaryButton: {
    minHeight: LAYOUT.touchTarget,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    color: COLORS.surface,
    fontWeight: '700',
  },
  secondaryButton: {
    minHeight: LAYOUT.touchTarget,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: COLORS.muted,
    fontWeight: '600',
  },
  cancelButton: {
    minHeight: LAYOUT.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
});
