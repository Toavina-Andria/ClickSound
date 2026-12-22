import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { AddItemFlow } from '../../components/AddItemFlow';
import { ItemCell } from '../../components/ItemCell';
import { TextPromptModal } from '../../components/TextPromptModal';
import { COLORS, LAYOUT } from '../../constants/theme';
import { TEXTS } from '../../constants/texts';
import { audioController } from '../../services/audioController';
import {
  deleteItem as deleteItemRow,
  listItems,
  updateCaption as updateCaptionRow,
} from '../../services/database';
import { deleteFilesForItem, fileExists } from '../../services/mediaFiles';
import type { Item } from '../../types/models';
import { computeColumns, toUserMessage, validateCaption } from '../../utils/helpers';

export default function CategoryScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name: string }>();
  const categoryId = Array.isArray(id) ? id[0] : id;
  const categoryName = Array.isArray(name) ? name[0] : name ?? TEXTS.appName;
  const db = useSQLiteContext();
  const { width } = useWindowDimensions();

  const [items, setItems] = useState<Item[]>([]);
  const [missingIds, setMissingIds] = useState<Set<string>>(new Set());
  const [activeId, setActiveId] = useState<string | null>(null);
  const [addVisible, setAddVisible] = useState(false);
  const [captionItem, setCaptionItem] = useState<Item | null>(null);

  const columns = computeColumns(width);
  const cellWidth = (width - LAYOUT.padding * 2 - LAYOUT.gap * (columns - 1)) / columns;
  const cellHeight = Math.round(cellWidth) + 34;
  const layout = useMemo(
    () => ({ cellWidth: Math.round(cellWidth), cellHeight }),
    [cellWidth, cellHeight],
  );

  useEffect(() => audioController.subscribe(setActiveId), []);

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      const load = async (): Promise<void> => {
        if (!categoryId) {
          return;
        }
        const loaded = await listItems(db, categoryId);
        if (!mounted) {
          return;
        }
        setItems(loaded);
        // La vérification des fichiers est différée pour ne pas ralentir l'affichage.
        setTimeout(() => {
          if (!mounted) {
            return;
          }
          setMissingIds(
            new Set(
              loaded
                .filter(
                  (item) =>
                    !fileExists(item.photoUri) ||
                    !fileExists(item.thumbnailUri) ||
                    !fileExists(item.audioUri),
                )
                .map((item) => item.id),
            ),
          );
        }, 0);
      };
      void load();
      return () => {
        mounted = false;
        audioController.stop();
      };
    }, [db, categoryId]),
  );

  const play = async (item: Item): Promise<void> => {
    try {
      await audioController.play(item.id, item.audioUri);
    } catch {
      Alert.alert(TEXTS.errorTitle, TEXTS.errorAudioPlay);
    }
  };

  const showActions = (item: Item): void => {
    Alert.alert(TEXTS.actionsTitle, item.caption || undefined, [
      { text: TEXTS.editCaption, onPress: () => setCaptionItem(item) },
      {
        text: TEXTS.delete,
        style: 'destructive',
        onPress: () => confirmDelete(item),
      },
      { text: TEXTS.cancel, style: 'cancel' },
    ]);
  };

  const confirmDelete = (item: Item): void => {
    Alert.alert(TEXTS.deleteElementTitle, TEXTS.deleteElementMessage, [
      { text: TEXTS.cancel, style: 'cancel' },
      {
        text: TEXTS.delete,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              if (activeId === item.id) {
                audioController.stop();
              }
              await deleteItemRow(db, item.id);
              deleteFilesForItem(item);
              setItems((current) => current.filter((candidate) => candidate.id !== item.id));
            } catch {
              Alert.alert(TEXTS.errorTitle, toUserMessage(undefined));
            }
          })();
        },
      },
    ]);
  };

  const saveCaption = async (value: string): Promise<void> => {
    const item = captionItem;
    setCaptionItem(null);
    if (!item) {
      return;
    }
    try {
      await updateCaptionRow(db, item.id, value.trim());
      const updated: Item = { ...item, caption: value.trim() };
      setItems((current) => current.map((candidate) => (candidate.id === item.id ? updated : candidate)));
    } catch {
      Alert.alert(TEXTS.errorTitle, toUserMessage(undefined));
    }
  };

  const reload = useCallback(async (): Promise<void> => {
    if (!categoryId) {
      return;
    }
    setItems(await listItems(db, categoryId));
  }, [db, categoryId]);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ title: categoryName }} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        numColumns={columns}
        contentContainerStyle={styles.list}
        columnWrapperStyle={styles.row}
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={7}
        removeClippedSubviews
        ListEmptyComponent={<Text style={styles.empty}>{TEXTS.emptyItems}</Text>}
        renderItem={({ item }) => (
          <View style={{ width: layout.cellWidth }}>
            <ItemCell
              item={item}
              height={layout.cellHeight}
              active={activeId === item.id}
              missing={missingIds.has(item.id)}
              onPress={() => void play(item)}
              onLongPress={() => showActions(item)}
            />
          </View>
        )}
      />

      <Pressable
        style={styles.fab}
        onPress={() => setAddVisible(true)}
        accessibilityLabel={TEXTS.addElement}
      >
        <Text style={styles.fabText}>+</Text>
      </Pressable>

      <AddItemFlow
        visible={addVisible}
        categoryId={categoryId ?? ''}
        onClose={() => setAddVisible(false)}
        onCreated={() => void reload()}
      />
      <TextPromptModal
        key={captionItem ? `${captionItem.id}-open` : 'caption-closed'}
        visible={captionItem !== null}
        title={TEXTS.captionTitle}
        placeholder={TEXTS.captionPlaceholder}
        initialValue={captionItem?.caption ?? ''}
        maxLength={120}
        confirmLabel={TEXTS.save}
        validate={validateCaption}
        onConfirm={(value) => void saveCaption(value)}
        onCancel={() => setCaptionItem(null)}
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
