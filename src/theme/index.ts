import { useMemo } from 'react';
import { ImageStyle, Platform, StyleSheet, TextStyle, useColorScheme, ViewStyle } from 'react-native';
import { useSettings } from '@/store/settings';
import type { Status } from '@/types';

/**
 * Design direction (2026): content-first, "barely-there" UI. White canvas, hairline
 * separators instead of boxes and shadows, structure from whitespace and a strong type
 * scale, monochrome ink for primary actions with one restrained accent, translucent
 * floating controls, spring-based motion. Light is the default; dark is opt-in.
 */
export interface Palette {
  scheme: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceAlt: string;
  /** Hairline separators and outlines. */
  border: string;
  /** Slightly stronger line for focused/selected outlines. */
  borderStrong: string;
  text: string;
  textMuted: string;
  textFaint: string;
  /** Primary action fill (near-black on light, near-white on dark). */
  ink: string;
  onInk: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
  overlay: string;
  /** Tint for translucent (blurred) chrome. */
  glass: string;
  status: Record<Status, string>;
}

const light: Palette = {
  scheme: 'light',
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#F4F4F6',
  border: 'rgba(12,12,20,0.08)',
  borderStrong: 'rgba(12,12,20,0.16)',
  text: '#0B0B0F',
  textMuted: '#62626E',
  textFaint: '#A3A3AE',
  ink: '#0B0B0F',
  onInk: '#FFFFFF',
  accent: '#4F46E5',
  accentSoft: 'rgba(79,70,229,0.08)',
  onAccent: '#FFFFFF',
  success: '#10A36B',
  warning: '#D9900B',
  danger: '#E5484D',
  overlay: 'rgba(250,250,252,0.55)',
  glass: 'rgba(255,255,255,0.72)',
  status: { queue: '#8A8A96', in_progress: '#4F46E5', completed: '#10A36B', dropped: '#E5484D' },
};

const dark: Palette = {
  scheme: 'dark',
  bg: '#09090B',
  surface: '#121215',
  surfaceAlt: '#1A1A1F',
  border: 'rgba(255,255,255,0.08)',
  borderStrong: 'rgba(255,255,255,0.18)',
  text: '#F5F5F7',
  textMuted: '#A1A1AD',
  textFaint: '#6A6A76',
  ink: '#F5F5F7',
  onInk: '#09090B',
  accent: '#8B85FF',
  accentSoft: 'rgba(139,133,255,0.12)',
  onAccent: '#09090B',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#FF6B6E',
  overlay: 'rgba(9,9,11,0.55)',
  glass: 'rgba(24,24,28,0.66)',
  status: { queue: '#8E8E9A', in_progress: '#8B85FF', completed: '#34D399', dropped: '#FF7A7D' },
};

export const radius = { sm: 10, md: 14, lg: 20, xl: 28, pill: 999 };
export const space = (n: number) => n * 4;
export const hairline = StyleSheet.hairlineWidth;

/** Space reserved at the bottom of tab screens for the floating tab bar. */
export const TAB_BAR_SPACE = 112;

const fontFamily = Platform.select({
  web: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  default: undefined, // SF Pro / Roboto
});

export const type = {
  display: { fontFamily, fontSize: 34, fontWeight: '800' as const, letterSpacing: -1.1 },
  title: { fontFamily, fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.6 },
  heading: { fontFamily, fontSize: 17, fontWeight: '600' as const, letterSpacing: -0.25 },
  body: { fontFamily, fontSize: 15, fontWeight: '400' as const, letterSpacing: -0.1 },
  label: { fontFamily, fontSize: 13, fontWeight: '600' as const, letterSpacing: -0.05 },
  caption: { fontFamily, fontSize: 12, fontWeight: '500' as const },
  overline: { fontFamily, fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.6, textTransform: 'uppercase' as const },
  number: { fontFamily, fontSize: 30, fontWeight: '700' as const, letterSpacing: -1, fontVariant: ['tabular-nums' as const] },
};

export const webOnly = <T extends object>(style: T) => (Platform.OS === 'web' ? style : {});

/** Very soft elevation, used only for floating things (tab bar, picked-up items). */
export const float = (p: Palette): ViewStyle => ({
  shadowColor: '#000',
  shadowOpacity: p.scheme === 'light' ? 0.08 : 0.4,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 8 },
  elevation: 8,
});

/** Current palette from the user's theme setting. Light is the default. */
export function useTheme(): Palette {
  const mode = useSettings((s) => s.themeMode);
  const system = useColorScheme();
  const scheme = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  return scheme === 'dark' ? dark : light;
}

type NamedStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;
/** Theme-aware StyleSheet, rebuilt only when the palette changes. */
export function useStyles<T extends NamedStyles>(factory: (p: Palette) => T): T {
  const p = useTheme();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => StyleSheet.create(factory(p)), [p]);
}

export const palettes = { dark, light };
