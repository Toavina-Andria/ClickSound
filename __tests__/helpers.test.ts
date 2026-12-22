import { computeColumns, validateCaption, validateCategoryName } from '../src/utils/helpers';

describe('utilitaires d’interface', () => {
  it('calcule des colonnes adaptatives bornées', () => {
    expect(computeColumns(320)).toBe(2);
    expect(computeColumns(600)).toBe(3);
    expect(computeColumns(1200)).toBe(5);
    expect(computeColumns(2000)).toBe(5);
  });

  it('valide les noms de catégorie et les légendes', () => {
    expect(validateCategoryName('  Chiens  ', ['Chats'])).toBeNull();
    expect(validateCategoryName('Chiens', ['chiens'])).toMatch(/existe déjà/);
    expect(validateCategoryName('', [])).toMatch(/Saisissez/);
    expect(validateCaption('x'.repeat(121))).toMatch(/120/);
    expect(validateCaption('Légende')).toBeNull();
  });
});
