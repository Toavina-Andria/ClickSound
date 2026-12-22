import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, LAYOUT } from '../constants/theme';
import { TEXTS } from '../constants/texts';
import type { Item } from '../types/models';

interface Props {
  item: Item;
  active: boolean;
  missing: boolean;
  height: number;
  onPress: () => void;
  onLongPress: () => void;
}

/** Cellule virtualisée : vignette légère, légende tronquée et surbrillance pendant la lecture. */
export function ItemCell({ item, active, missing, height, onPress, onLongPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={item.caption || TEXTS.appName}
      style={({ pressed }) => [
        styles.card,
        { height },
        active && styles.active,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.imageContainer}>
        <Image
          source={{ uri: item.thumbnailUri }}
          style={styles.image}
          contentFit="cover"
          cachePolicy="memory"
        />
        {missing ? (
          <View style={styles.missingOverlay}>
            <Text style={styles.missingText}>{TEXTS.missingFile}</Text>
          </View>
        ) : null}
      </View>
      {item.caption ? (
        <Text style={styles.caption} numberOfLines={LAYOUT.captionLines}>
          {item.caption}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radius,
    borderWidth: 2,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  active: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  pressed: {
    opacity: 0.75,
  },
  imageContainer: {
    flex: 1,
    backgroundColor: COLORS.border,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  missingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.overlay,
  },
  missingText: {
    color: COLORS.surface,
    fontWeight: '700',
    textAlign: 'center',
  },
  caption: {
    height: 34,
    color: COLORS.text,
    fontSize: 13,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
});
