import { Image } from 'expo-image';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, LAYOUT } from '../constants/theme';
import { TEXTS } from '../constants/texts';

interface Props {
  visible: boolean;
  title: string;
  placeholder?: string;
  initialValue?: string;
  maxLength: number;
  confirmLabel: string;
  validate?: (value: string) => string | null;
  imageUri?: string | null;
  imageLabel?: string;
  pickingImage?: boolean;
  onPickImage?: () => void;
  onConfirm: (value: string) => void;
  onCancel: () => void;
}

/** Modale de saisie réutilisée pour les catégories et les légendes. */
export function TextPromptModal({
  visible,
  title,
  placeholder,
  initialValue = '',
  maxLength,
  confirmLabel,
  validate,
  imageUri = null,
  imageLabel = TEXTS.chooseCategoryImage,
  pickingImage = false,
  onPickImage,
  onConfirm,
  onCancel,
}: Props) {
  // Le parent change la clé du composant à chaque ouverture : l'état est donc neuf ici.
  const [value, setValue] = useState(initialValue);
  const [error, setError] = useState<string | null>(null);

  const confirm = (): void => {
    const message = validate?.(value) ?? null;
    if (message) {
      setError(message);
      return;
    }
    onConfirm(value.trim());
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={styles.dismiss} onPress={onCancel} accessibilityLabel={TEXTS.cancel} />
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={(text) => {
              setValue(text);
              setError(null);
            }}
            placeholder={placeholder}
            placeholderTextColor={COLORS.muted}
            maxLength={maxLength}
            autoFocus
            autoCapitalize="sentences"
            accessibilityLabel={title}
          />
          {onPickImage ? (
            <View style={styles.imageSection}>
              {imageUri ? (
                <Image
                  source={{ uri: imageUri }}
                  style={styles.imagePreview}
                  contentFit="cover"
                  cachePolicy="memory"
                />
              ) : null}
              <Pressable
                style={styles.imageButton}
                onPress={onPickImage}
                disabled={pickingImage}
                accessibilityRole="button"
                accessibilityLabel={imageLabel}
              >
                <Text style={styles.imageButtonText}>
                  {pickingImage ? TEXTS.loading : imageLabel}
                </Text>
              </Pressable>
            </View>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={styles.actions}>
            <Pressable style={styles.secondary} onPress={onCancel}>
              <Text style={styles.secondaryText}>{TEXTS.cancel}</Text>
            </Pressable>
            <Pressable style={styles.primary} onPress={confirm}>
              <Text style={styles.primaryText}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: LAYOUT.padding,
    backgroundColor: COLORS.overlay,
  },
  dismiss: {
    position: 'absolute',
    inset: 0,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radius,
    padding: LAYOUT.padding,
    gap: 12,
  },
  title: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: '700',
  },
  input: {
    minHeight: LAYOUT.touchTarget,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    color: COLORS.text,
    backgroundColor: COLORS.background,
  },
  imageSection: {
    gap: 8,
  },
  imagePreview: {
    width: '100%',
    height: 140,
    borderRadius: 12,
    backgroundColor: COLORS.background,
  },
  imageButton: {
    minHeight: LAYOUT.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  imageButtonText: {
    color: COLORS.primaryDark,
    fontWeight: '600',
  },
  error: {
    color: COLORS.danger,
    fontSize: 13,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  secondary: {
    minHeight: LAYOUT.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: COLORS.background,
  },
  secondaryText: {
    color: COLORS.muted,
    fontWeight: '600',
  },
  primary: {
    minHeight: LAYOUT.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
  },
  primaryText: {
    color: COLORS.surface,
    fontWeight: '700',
  },
});
