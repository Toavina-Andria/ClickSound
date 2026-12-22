import { AppError } from '../src/shared/errors';
import { calculerColonnes } from '../src/shared/layout';
import {
  validerId,
  validerLegende,
  validerNomCategorie,
  verifierExtension,
  EXTENSIONS_AUDIO,
  EXTENSIONS_PHOTO
} from '../src/shared/validation';

describe('Validation des entrées', () => {
  it('accepte et normalise un nom de catégorie', () => {
    expect(validerNomCategorie('  Voyage  ')).toBe('Voyage');
    expect(() => validerNomCategorie('')).toThrow(AppError);
    expect(() => validerNomCategorie('x'.repeat(61))).toThrow(AppError);
    expect(() => validerNomCategorie(42)).toThrow(AppError);
  });

  it('accepte une légende vide ou courte, refuse une légende trop longue', () => {
    expect(validerLegende(undefined)).toBe('');
    expect(validerLegende('  Texte  ')).toBe('Texte');
    expect(() => validerLegende('x'.repeat(201))).toThrow(AppError);
  });

  it('refuse les identifiants qui ne sont pas des UUID', () => {
    expect(validerId('11111111-1111-4111-8111-111111111111')).toBe(
      '11111111-1111-4111-8111-111111111111'
    );
    expect(() => validerId('../secret')).toThrow(AppError);
    expect(() => validerId(12)).toThrow(AppError);
  });

  it('filtre les extensions par type de média', () => {
    expect(verifierExtension('C:\\Photos\\chat.JPEG', EXTENSIONS_PHOTO)).toBe('.jpeg');
    expect(verifierExtension('C:\\Sons\\voice.MP3', EXTENSIONS_AUDIO)).toBe('.mp3');
    expect(() => verifierExtension('chat.exe', EXTENSIONS_PHOTO)).toThrow(AppError);
  });

  it('adapte le nombre de colonnes à la largeur de la fenêtre', () => {
    expect(calculerColonnes(0)).toBe(1);
    expect(calculerColonnes(300)).toBe(1);
    expect(calculerColonnes(500)).toBe(2);
    expect(calculerColonnes(1000)).toBe(5);
    expect(calculerColonnes(5000)).toBe(6);
  });
});
