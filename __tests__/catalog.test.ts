import {
  addItem,
  createCategory,
  detectMissingItems,
  detectOrphanUris,
  emptyCatalog,
  removeCategory,
  removeItem,
  updateCaption,
  type CatalogState,
} from '../src/services/catalog';

const category = { id: 'cat-1', name: 'Animaux', createdAt: 1 };

function sampleState(): CatalogState {
  return {
    categories: [category],
    items: [
      {
        id: 'item-1',
        categoryId: 'cat-1',
        caption: 'Chien',
        photoUri: 'media/photos/a.jpg',
        thumbnailUri: 'media/thumbs/a.jpg',
        audioUri: 'media/audio/a.mp3',
        createdAt: 2,
      },
    ],
  };
}

describe('catalogue (services purs)', () => {
  it('crée une catégorie, refuse un doublon et garde le reste de l’état intact', () => {
    const created = createCategory(emptyCatalog, '  Animaux  ', 'cat-1', 1);
    expect(created?.categories[0].name).toBe('Animaux');
    expect(created?.categories[0].coverUri).toBeNull();
    expect(createCategory(created!, 'animaux', 'cat-2', 2)).toBeNull();
    expect(createCategory(emptyCatalog, '   ', 'cat-2', 2)).toBeNull();
    expect(emptyCatalog.categories).toHaveLength(0);
  });

  it('ajoute un élément puis supprime ses références sans toucher aux autres', () => {
    const withItem = addItem(
      sampleState(),
      {
        categoryId: 'cat-1',
        caption: '  Chat  ',
        photoUri: 'media/photos/b.jpg',
        thumbnailUri: 'media/thumbs/b.jpg',
        audioUri: 'media/audio/b.mp3',
      },
      'item-2',
      3,
    );
    expect(withItem?.items).toHaveLength(2);
    expect(withItem?.items[1].caption).toBe('Chat');
    expect(
      addItem(
        sampleState(),
        {
          categoryId: 'inconnu',
          caption: '',
          photoUri: 'p',
          thumbnailUri: 't',
          audioUri: 'a',
        },
        'item-3',
        4,
      ),
    ).toBeNull();

    const afterRemove = removeItem(withItem!, 'item-2');
    expect(afterRemove.items.map((item) => item.id)).toEqual(['item-1']);
  });

  it('supprime une catégorie avec ses éléments sans toucher aux autres', () => {
    const state: CatalogState = {
      categories: [
        category,
        { id: 'cat-2', name: 'Voyages', createdAt: 2 },
      ],
      items: [
        ...sampleState().items,
        {
          id: 'item-2',
          categoryId: 'cat-2',
          caption: 'Plage',
          photoUri: 'media/photos/b.jpg',
          thumbnailUri: 'media/thumbs/b.jpg',
          audioUri: 'media/audio/b.mp3',
          createdAt: 3,
        },
      ],
    };

    const afterRemove = removeCategory(state, 'cat-1');
    expect(afterRemove.categories.map((entry) => entry.id)).toEqual(['cat-2']);
    expect(afterRemove.items.map((item) => item.id)).toEqual(['item-2']);
    expect(state.categories).toHaveLength(2);
    expect(state.items).toHaveLength(2);
    expect(removeCategory(state, 'inconnu')).toEqual(state);
  });

  it('modifie uniquement la légende demandée', () => {
    const state = sampleState();
    const updated = updateCaption(state, 'item-1', '  Nouveau libellé  ');
    expect(updated.items[0].caption).toBe('Nouveau libellé');
    expect(state.items[0].caption).toBe('Chien');
  });

  it('détecte les éléments dont un fichier manque', () => {
    const state = sampleState();
    const exists = (uri: string): boolean => uri !== 'media/audio/a.mp3';
    expect(detectMissingItems(state, exists)).toEqual(['item-1']);
    expect(detectMissingItems(state, () => true)).toEqual([]);
  });

  it('détecte les fichiers orphelins après annulation ou suppression', () => {
    const state = sampleState();
    expect(
      detectOrphanUris(state, [
        'media/photos/a.jpg',
        'media/thumbs/a.jpg',
        'media/audio/a.mp3',
        'media/audio/orphelin.mp3',
      ]),
    ).toEqual(['media/audio/orphelin.mp3']);
  });
});
