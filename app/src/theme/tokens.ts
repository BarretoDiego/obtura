import { Platform } from 'react-native';

/**
 * Obtura Industrial Camera Design System
 * Inspired by Leica Q3, Hasselblad X2D 100C, Halide Mark II & Ricoh GR III.
 */
export const COLORS = {
  // Obsidian & Machined Chassis
  obsidian: '#090A0C',
  chassis: '#111318',
  surface: '#171A21',
  machined: '#1A1E26',
  elevated: '#222732',
  bezel: '#2A303E',

  // Hairline Optical Borders
  borderSubtle: 'rgba(255, 255, 255, 0.06)',
  borderHairline: 'rgba(255, 255, 255, 0.09)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  borderBrass: 'rgba(245, 166, 35, 0.34)',

  // Instrument Accents
  amber: '#F5A623',
  amberSoft: 'rgba(245, 166, 35, 0.15)',
  amberGlow: 'rgba(245, 166, 35, 0.35)',
  crimson: '#E5484D',
  crimsonSoft: 'rgba(229, 72, 77, 0.16)',
  crimsonGlow: 'rgba(229, 72, 77, 0.42)',
  cyan: '#38BDF8',
  cyanSoft: 'rgba(56, 189, 248, 0.15)',
  emerald: '#22C55E',
  emeraldSoft: 'rgba(34, 197, 94, 0.15)',
  violet: '#A78BFA',
  violetSoft: 'rgba(167, 139, 250, 0.15)',

  // Text Hierarchy
  textPrimary: '#F4F5F7',
  textSecondary: '#A0A7B4',
  textMuted: '#6B7280',
  textInverse: '#090A0C',

  // Translucent Viewfinder HUD
  hudGlass: 'rgba(9, 10, 12, 0.76)',
  hudGlassStrong: 'rgba(11, 13, 18, 0.88)',
  hudPill: 'rgba(18, 21, 28, 0.82)',
} as const;

export const RADIUS = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
} as const;

export const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  web: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  default: 'monospace',
});

export const TABULAR_NUMS = {
  fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  fontFamily: MONO_FONT,
};

export const WEB_TRANSITION = Platform.OS === 'web'
  ? ({ transition: 'all 140ms cubic-bezier(0.22, 1, 0.36, 1)' } as Record<string, unknown>)
  : {};
