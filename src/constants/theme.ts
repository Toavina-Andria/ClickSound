/** Palette claire dérivée de la couleur choisie pour l'icône (bleu « verre audio »). */
export const COLORS = {
  primary: '#1D4ED8',
  primaryDark: '#1E3A8A',
  primarySoft: '#DBEAFE',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  text: '#0F172A',
  muted: '#475569',
  border: '#CBD5E1',
  danger: '#B91C1C',
  overlay: 'rgba(15, 23, 42, 0.55)',
} as const;

export const LAYOUT = {
  padding: 16,
  gap: 12,
  targetCellWidth: 140,
  minColumns: 2,
  maxColumns: 5,
  touchTarget: 48,
  radius: 16,
  captionLines: 2,
} as const;
