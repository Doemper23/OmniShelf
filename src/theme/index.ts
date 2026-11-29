import { useMemo } from 'react';
import { ImageStyle, Platform, StyleSheet, TextStyle, useColorScheme, ViewStyle } from 'react-native';
import { useSettings } from '@/store/settings';
import type { Status } from '@/types';

export interface Palette {
  scheme: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
  overlay: string;
  status: Record<Status, string>;
}

const dark: Palette = {
  scheme: 'dark',
  bg: '#0B0B0F',
  surface: '#15151B',
  surfaceAlt: '#1E1E26',
  border: '#2A2A35',
  text: '#F4F4F6',
  textMuted: '#A3A3B2',
  textFaint: '#6E6E7C',
  accent: '#8B7BFF',
  accentSoft: 'rgba(139,123,255,0.16)',
  onAccent: '#0B0B0F',
  success: '#3DD598',
  warning: '#FFB547',
  danger: '#FF6B6B',
  overlay: 'rgba(0,0,0,0.55)',
  status: { queue: '#A3A3B2', in_progress: '#8B7BFF', completed: '#3DD598', dropped: '#FF8A7A' },
};

const light: Palette = {
  scheme: 'light',
  bg: '#F6F6F9',
  surface: '#FFFFFF',
  surfaceAlt: '#EEEEF3',
  border: '#E1E1E8',
  text: '#121218',
  textMuted: '#5B5B6A',
  textFaint: '#9696A3',
  accent: '#5A47E8',
  accentSoft: 'rgba(90,71,232,0.10)',
  onAccent: '#FFFFFF',
  success: '#0E9F6E',
  warning: '#B7791F',
  danger: '#D64545',
  overlay: 'rgba(18,18,24,0.35)',
  status: { queue: '#6E6E7C', in_progress: '#5A47E8', completed: '#0E9F6E', dropped: '#D35D4E' },
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };
export const space = (n: number) => n * 4;

export const type = {
  display: { fontSize: 30, fontWeight: '800' as const, letterSpacing: -0.6 },
  title: { fontSize: 22, fontWeight: '700' as const, letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: '700' as const, letterSpacing: -0.2 },
  body: { fontSize: 15, fontWeight: '400' as const },
  label: { fontSize: 13, fontWeight: '600' as const },
  caption: { fontSize: 12, fontWeight: '500' as const },
  overline: { fontSize: 11, fontWeight: '700' as const, letterSpacing: 0.8, textTransform: 'uppercase' as const },
};

export const webOnly = <T extends object>(style: T) => (Platform.OS === 'web' ? style : {});

/** Current palette from the user's theme setting (system / dark / light). Dark is the default. */
export function useTheme(): Palette {
  const mode = useSettings((s) => s.themeMode);
  const system = useColorScheme();
  const scheme = mode === 'system' ? (system === 'light' ? 'light' : 'dark') : mode;
  return scheme === 'light' ? light : dark;
}

/** Theme-aware StyleSheet, rebuilt only when the palette changes. */
type NamedStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;
export function useStyles<T extends NamedStyles>(factory: (p: Palette) => T): T {
  const p = useTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => StyleSheet.create(factory(p)), [p]);
}

export const palettes = { dark, light };
