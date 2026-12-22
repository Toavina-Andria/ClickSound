import * as SQLite from 'expo-sqlite';
import type { Category, Item } from '../types/models';

export type ClickSoundDatabase = SQLite.SQLiteDatabase;

const DATABASE_NAME = 'clicksound.db';
const SCHEMA_VERSION = 2;

interface CategoryRow {
  id: string;
  name: string;
  created_at: number;
  cover_uri: string | null;
}

interface ItemRow {
  id: string;
  category_id: string;
  caption: string;
  photo_uri: string;
  thumbnail_uri: string;
  audio_uri: string;
  created_at: number;
}

/** Schéma versionné : chaque version ajoute ses tables, puis met à jour user_version. */
export async function migrate(db: ClickSoundDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  await db.withTransactionAsync(async () => {
    const current = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
    const version = current?.user_version ?? 0;
    if (version >= SCHEMA_VERSION) {
      return;
    }
    if (version === 0) {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY NOT NULL,
          name TEXT NOT NULL COLLATE NOCASE UNIQUE,
          created_at INTEGER NOT NULL,
          cover_uri TEXT
        );
        CREATE TABLE IF NOT EXISTS items (
          id TEXT PRIMARY KEY NOT NULL,
          category_id TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
          caption TEXT NOT NULL DEFAULT '',
          photo_uri TEXT NOT NULL,
          thumbnail_uri TEXT NOT NULL,
          audio_uri TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS items_by_category ON items(category_id, created_at DESC);
      `);
    } else if (version === 1) {
      await db.execAsync('ALTER TABLE categories ADD COLUMN cover_uri TEXT');
    }
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

export async function openDatabase(): Promise<ClickSoundDatabase> {
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  await migrate(db);
  return db;
}

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    coverUri: row.cover_uri ?? null,
  };
}

function toItem(row: ItemRow): Item {
  return {
    id: row.id,
    categoryId: row.category_id,
    caption: row.caption,
    photoUri: row.photo_uri,
    thumbnailUri: row.thumbnail_uri,
    audioUri: row.audio_uri,
    createdAt: row.created_at,
  };
}

export async function listCategories(db: ClickSoundDatabase): Promise<Category[]> {
  const rows = await db.getAllAsync<CategoryRow>(
    'SELECT id, name, created_at, cover_uri FROM categories ORDER BY created_at ASC',
  );
  return rows.map(toCategory);
}

export async function countItemsByCategory(
  db: ClickSoundDatabase,
): Promise<Record<string, number>> {
  const rows = await db.getAllAsync<{ category_id: string; total: number }>(
    'SELECT category_id, COUNT(*) AS total FROM items GROUP BY category_id',
  );
  return Object.fromEntries(rows.map((row) => [row.category_id, row.total]));
}

export async function listItems(
  db: ClickSoundDatabase,
  categoryId: string,
): Promise<Item[]> {
  const rows = await db.getAllAsync<ItemRow>(
    'SELECT id, category_id, caption, photo_uri, thumbnail_uri, audio_uri, created_at ' +
      'FROM items WHERE category_id = ? ORDER BY created_at DESC',
    [categoryId],
  );
  return rows.map(toItem);
}

export async function getItem(db: ClickSoundDatabase, id: string): Promise<Item | null> {
  const row = await db.getFirstAsync<ItemRow>(
    'SELECT id, category_id, caption, photo_uri, thumbnail_uri, audio_uri, created_at ' +
      'FROM items WHERE id = ?',
    [id],
  );
  return row ? toItem(row) : null;
}

export async function insertCategory(db: ClickSoundDatabase, category: Category): Promise<void> {
  await db.runAsync(
    'INSERT INTO categories (id, name, created_at, cover_uri) VALUES (?, ?, ?, ?)',
    [category.id, category.name, category.createdAt, category.coverUri ?? null],
  );
}

/** Remplace l'image d'une catégorie existante. */
export async function updateCategoryCover(
  db: ClickSoundDatabase,
  categoryId: string,
  coverUri: string | null,
): Promise<Category | null> {
  const row = await db.getFirstAsync<CategoryRow>(
    'SELECT id, name, created_at, cover_uri FROM categories WHERE id = ?',
    [categoryId],
  );
  if (!row) {
    return null;
  }

  await db.runAsync('UPDATE categories SET cover_uri = ? WHERE id = ?', [coverUri, categoryId]);
  return toCategory({ ...row, cover_uri: coverUri });
}

async function insertItemRow(db: ClickSoundDatabase, item: Item): Promise<void> {
  await db.runAsync(
    'INSERT INTO items (id, category_id, caption, photo_uri, thumbnail_uri, audio_uri, created_at) ' +
      'VALUES (?, ?, ?, ?, ?, ?, ?)',
    [
      item.id,
      item.categoryId,
      item.caption,
      item.photoUri,
      item.thumbnailUri,
      item.audioUri,
      item.createdAt,
    ],
  );
}

export async function insertItem(db: ClickSoundDatabase, item: Item): Promise<void> {
  await db.withTransactionAsync(async () => {
    await insertItemRow(db, item);
  });
}

export interface RemovedCategory {
  category: Category;
  items: Item[];
}

/**
 * Supprime la catégorie et, par cascade, ses fiches dans une seule transaction.
 * Les fiches sont retournées pour permettre le nettoyage des fichiers ensuite.
 */
export async function deleteCategory(
  db: ClickSoundDatabase,
  categoryId: string,
): Promise<RemovedCategory | null> {
  const row = await db.getFirstAsync<CategoryRow>(
    'SELECT id, name, created_at, cover_uri FROM categories WHERE id = ?',
    [categoryId],
  );
  if (!row) {
    return null;
  }

  const items = await listItems(db, categoryId);
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM categories WHERE id = ?', [categoryId]);
  });
  return { category: toCategory(row), items };
}

/** Restaure une catégorie supprimée si ses fichiers n'ont pas pu être effacés. */
export async function restoreCategory(
  db: ClickSoundDatabase,
  removed: RemovedCategory,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    await insertCategory(db, removed.category);
    for (const item of removed.items) {
      await insertItemRow(db, item);
    }
  });
}

export async function updateCaption(
  db: ClickSoundDatabase,
  id: string,
  caption: string,
): Promise<void> {
  await db.runAsync('UPDATE items SET caption = ? WHERE id = ?', [caption, id]);
}

export async function deleteItem(db: ClickSoundDatabase, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM items WHERE id = ?', [id]);
  });
}
