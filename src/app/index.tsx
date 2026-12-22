import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TextPromptModal } from '../components/TextPromptModal';
import { COLORS, LAYOUT } from '../constants/theme';
import { TEXTS } from '../constants/texts';
import { audioController } from '../services/audioController';
import {
  countItemsByCategory,
  deleteCategory,
  insertCategory,
  listCategories,
  restoreCategory,
  updateCategoryCover,
} from '../services/database';
import {
  deleteCategoryCover,
  deleteFilesForItems,
  fileExists,
  importCategoryCover,
} from '../services/mediaFiles';
import { pickPhoto } from '../services/mediaPicker';
import type { Category } from '../types/models';
import { createId, normalizeName, toUserMessage, validateCategoryName } from '../utils/helpers';

export default function HomeScreen() {
  const db = useSQLiteContext();
  const [categories, setCategories] = useState<Category[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [promptVisible, setPromptVisible] = useState(false);
  const [coverDraftUri, setCoverDraftUri] = useState<string | null>(null);
  const [pickingCover, setPickingCover] = useState(false);

  const load = useCallback(
    async (estActif: () => boolean = () => true): Promise<void> => {
      const [loadedCategories, loadedCounts] = await Promise.all([
        listCategories(db),
        countItemsByCategory(db),
      ]);
      if (estActif()) {
        setCategories(loadedCategories);
        setCounts(loadedCounts);
      }
    },
    [db],
  );

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      void load(() => mounted);
      return () => {
        mounted = false;
      };
    }, [load]),
  );

  const pickCover = async (): Promise<void> => {
    setPickingCover(true);
    try {
      const picked = await pickPhoto();
      if (picked === null) {
        return;
      }
      const uri = await importCategoryCover(picked.uri);
      if (coverDraftUri !== null && coverDraftUri !== uri) {
        deleteCategoryCover(coverDraftUri);
      }
      setCoverDraftUri(uri);
    } catch (error) {
      Alert.alert(TEXTS.errorTitle, toUserMessage(error));
    } finally {
      setPickingCover(false);
    }
  };

  const cancelCreate = (): void => {
    if (coverDraftUri !== null) {
      deleteCategoryCover(coverDraftUri);
    }
    setCoverDraftUri(null);
    setPromptVisible(false);
  };

  const create = async (value: string): Promise<void> => {
    const name = normalizeName(value);
    setPromptVisible(false);
    if (validateCategoryName(name, categories.map((category) => category.name)) !== null) {
      if (coverDraftUri !== null) {
        deleteCategoryCover(coverDraftUri);
        setCoverDraftUri(null);
      }
      return;
    }

    const draft = coverDraftUri;
    setCoverDraftUri(null);
    try {
      await insertCategory(db, {
        id: createId(),
        name,
        createdAt: Date.now(),
        coverUri: draft,
      });
      await load();
    } catch (error) {
      if (draft !== null) {
        deleteCategoryCover(draft);
      }
      Alert.alert(TEXTS.errorTitle, toUserMessage(error));
    }
  };

  const showActions = (category: Category): void => {
    Alert.alert(TEXTS.actionsTitle, category.name, [
      {
        text: TEXTS.changeCategoryImage,
        onPress: () => void changeCover(category),
      },
      {
        text: TEXTS.deleteCategory,
        style: 'destructive',
        onPress: () => confirmDelete(category),
      },
      { text: TEXTS.cancel, style: 'cancel' },
    ]);
  };

  const changeCover = async (category: Category): Promise<void> => {
    try {
      const picked = await pickPhoto();
      if (picked === null) {
        return;
      }

      const uri = await importCategoryCover(picked.uri);
      const updated = await updateCategoryCover(db, category.id, uri);
      if (updated === null) {
        deleteCategoryCover(uri);
        Alert.alert(TEXTS.errorTitle, TEXTS.categoryGone);
        await load();
        return;
      }

      const previous = category.coverUri ?? null;
      if (previous !== null && previous !== uri && !deleteCategoryCover(previous)) {
        await updateCategoryCover(db, category.id, previous);
        deleteCategoryCover(uri);
        Alert.alert(TEXTS.errorTitle, TEXTS.deleteCategoryFailed);
        await load();
        return;
      }

      setCategories((current) =>
        current.map((candidate) => (candidate.id === category.id ? updated : candidate)),
      );
      Alert.alert(TEXTS.appName, TEXTS.categoryImageUpdated);
    } catch (error) {
      Alert.alert(TEXTS.errorTitle, toUserMessage(error));
      await load().catch(() => undefined);
    }
  };

  const confirmDelete = (category: Category): void => {
    Alert.alert(TEXTS.deleteCategoryTitle, TEXTS.deleteCategoryMessage, [
      { text: TEXTS.cancel, style: 'cancel' },
      {
        text: TEXTS.delete,
        style: 'destructive',
        onPress: () => {
          void remove(category);
        },
      },
    ]);
  };

  const remove = async (category: Category): Promise<void> => {
    try {
      audioController.stop();
      const removed = await deleteCategory(db, category.id);
      if (removed === null) {
        Alert.alert(TEXTS.errorTitle, TEXTS.categoryGone);
        await load();
        return;
      }

      const fichiersOk = deleteFilesForItems(removed.items);
      const couvertureOk = deleteCategoryCover(removed.category.coverUri);
      if (!fichiersOk || !couvertureOk) {
        await restoreCategory(db, removed);
        Alert.alert(TEXTS.errorTitle, TEXTS.deleteCategoryFailed);
        await load();
        return;
      }

      setCounts((current) =>
        Object.fromEntries(Object.entries(current).filter(([key]) => key !== category.id)),
      );
      setCategories((current) => current.filter((candidate) => candidate.id !== category.id));
    } catch {
      Alert.alert(TEXTS.errorTitle, toUserMessage(undefined));
      await load().catch(() => undefined);
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={categories}
        keyExtractor={(category) => category.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Text style={styles.empty}>{TEXTS.emptyCategories}</Text>
        }
        renderItem={({ item }) => {
          const couverture = item.coverUri ?? null;
          const avecImage = couverture !== null && fileExists(couverture);
          return (
            <View style={styles.cardRow}>
              <Pressable
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                onPress={() =>
                  router.push({
                    pathname: '/category/[id]',
                    params: { id: item.id, name: item.name },
                  })
                }
                onLongPress={() => showActions(item)}
              >
                {avecImage ? (
                  <Image
                    source={{ uri: couverture }}
                    style={styles.cardImage}
                    contentFit="cover"
                    cachePolicy="memory"
                  />
                ) : (
                  <View style={styles.cardPlaceholder}>
                    <Text style={styles.cardInitial}>
                      {item.name.slice(0, 1).toLocaleUpperCase('fr')}
                    </Text>
                  </View>
                )}
                <View style={styles.cardInfo}>
                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={styles.cardCount}>{TEXTS.categoryCount(counts[item.id] ?? 0)}</Text>
                </View>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
                onPress={() => confirmDelete(item)}
                accessibilityRole="button"
                accessibilityLabel={TEXTS.deleteCategoryFor(item.name)}
                hitSlop={8}
              >
                <Text style={styles.deleteButtonText}>×</Text>
              </Pressable>
            </View>
          );
        }}
      />

      <Pressable
        style={styles.fab}
        onPress={() => setPromptVisible(true)}
        accessibilityLabel={TEXTS.newCategory}
      >
        <Text style={styles.fabText}>+</Text>
      </Pressable>

      <TextPromptModal
        key={promptVisible ? 'category-open' : 'category-closed'}
        visible={promptVisible}
        title={TEXTS.newCategory}
        placeholder={TEXTS.categoryNamePlaceholder}
        maxLength={40}
        confirmLabel={TEXTS.create}
        validate={(value) => validateCategoryName(value, categories.map((category) => category.name))}
        imageUri={coverDraftUri}
        imageLabel={TEXTS.chooseCategoryImage}
        pickingImage={pickingCover}
        onPickImage={() => void pickCover()}
        onConfirm={(value) => void create(value)}
        onCancel={cancelCreate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  list: {
    padding: LAYOUT.padding,
    flexGrow: 1,
  },
  row: {
    gap: LAYOUT.gap,
    marginBottom: LAYOUT.gap,
  },
  cardRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  card: {
    flex: 1,
    minHeight: 150,
    backgroundColor: COLORS.surface,
    borderRadius: LAYOUT.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.7,
  },
  cardImage: {
    width: '100%',
    height: 96,
    backgroundColor: COLORS.background,
  },
  cardPlaceholder: {
    width: '100%',
    height: 96,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInitial: {
    color: COLORS.primaryDark,
    fontSize: 34,
    fontWeight: '700',
  },
  cardInfo: {
    padding: 12,
    gap: 4,
  },
  cardTitle: {
    color: COLORS.text,
    fontSize: 17,
    fontWeight: '700',
  },
  cardCount: {
    color: COLORS.muted,
    fontSize: 13,
  },
  deleteButton: {
    width: 36,
    minHeight: 150,
    borderRadius: LAYOUT.radius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonText: {
    color: COLORS.danger,
    fontSize: 22,
    fontWeight: '700',
  },
  empty: {
    color: COLORS.muted,
    fontSize: 16,
    textAlign: 'center',
    marginTop: 80,
    paddingHorizontal: LAYOUT.padding,
  },
  fab: {
    position: 'absolute',
    right: LAYOUT.padding,
    bottom: 32,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  fabText: {
    color: COLORS.surface,
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '600',
  },
});
