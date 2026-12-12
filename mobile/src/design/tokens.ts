/**
 * Design tokens extraits de gas/styles/Styles.html (audit §2.1).
 * Même palette, mêmes rayons, même nav flottante : la ressemblance avec
 * l'Apps Script est une exigence, pas un accident. Seules retouches :
 * couleur propre pour « Dette » et textes atténués un peu relevés
 * (accessibilité, audit §2.4).
 */

export interface Theme {
  background: string;
  surfaceRgb: string;
  text: string;
  muted: string;
  card: string;
  border: string;
  input: string;
  primary: string;
  primary2: string;
  primary3: string;
  primarySoft: string;
  primaryGlow: string;
  success: string;
  danger: string;
  warning: string;
  toast: string;
  shadowColor: string;
}

export const darkTheme: Theme = {
  background: '#0d0d1a',
  surfaceRgb: '255,255,255',
  text: 'rgba(255,255,255,0.92)',
  muted: 'rgba(255,255,255,0.55)', // 0,46 dans l'Apps Script, relevé pour le contraste
  card: 'rgba(255,255,255,0.10)',
  border: 'rgba(255,255,255,0.15)',
  input: 'rgba(255,255,255,0.07)',
  primary: '#818cf8',
  primary2: '#6366f1',
  primary3: '#8b5cf6',
  primarySoft: 'rgba(129,140,248,0.12)',
  primaryGlow: 'rgba(129,140,248,0.55)',
  success: '#34d399',
  danger: '#f87171',
  warning: '#ffb300',
  toast: 'rgba(20,12,42,0.96)',
  shadowColor: '#000000',
};

export const lightTheme: Theme = {
  ...darkTheme,
  background: '#f8fafc',
  surfaceRgb: '15,23,42',
  text: 'rgba(15,23,42,0.92)',
  muted: 'rgba(15,23,42,0.55)',
  card: 'rgba(15,23,42,0.06)',
  border: 'rgba(15,23,42,0.12)',
  input: 'rgba(15,23,42,0.05)',
  primary: '#6366f1',
  primaryGlow: 'rgba(99,102,241,0.35)',
  shadowColor: '#0f172a',
};

/** Palette néon des règles / pochettes et de la météo. */
export const neon = {
  blue: '#00d4ff',
  red: '#ff2d43',
  pink: '#ff2d78',
  yellow: '#ffff78',
  green: '#00ff88',
  orange: '#ff7043',
  purple: '#b24bff',
  cyan: '#22d3ee',
} as const;

/** Dégradé de marque (alfredGrad dans gas/App.html). */
export const brandGradient = ['#818cf8', '#6366f1', '#8b5cf6', '#22d3ee'] as const;

export const shape = {
  radiusCard: 20,
  radiusPill: 999,
  cardPadding: 15,
  navHeight: 64,
  navMarginRatio: 0.04, // 4vw dans l'Apps Script
  blurIntensity: 20,
} as const;

export const typography = {
  heroAmount: 42, // 2,6 rem
  cardTitle: 11, // petites capitales espacées
  body: 15,
  small: 13,
  // Chiffres tabulaires pour le prévisionnel : fontVariant: ['tabular-nums']
} as const;
