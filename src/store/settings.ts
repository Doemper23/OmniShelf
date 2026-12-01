import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useMemo } from 'react';
import { DEFAULT_TITLE_MODES, TitleMode, TitlePrefs } from '@/lib/languages';
import { Category } from '@/types';
import { uuid } from '@/lib/id';

export type ThemeMode = 'system' | 'dark' | 'light';
export type LibraryView = 'grid' | 'list';

interface SettingsState {
  /** App (UI) language. */
  uiLanguage: string;
  /** How titles are shown, per category. */
  titleModes: Record<Category, TitleMode>;
  themeMode: ThemeMode;
  libraryView: LibraryView;
  /** Last category opened in the Library. */
  libraryCategory: Category;
  /** GDPR: anonymous analytics are opt-in. */
  analyticsConsent: boolean;
  /** Random, non-personal install id used only for anonymous analytics. */
  installId: string;
  setUiLanguage: (lang: string) => void;
  setTitleMode: (category: Category, mode: TitleMode) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setLibraryView: (view: LibraryView) => void;
  setLibraryCategory: (category: Category) => void;
  setAnalyticsConsent: (on: boolean) => void;
}

/** Languages the interface is available in. */
/** The app is Hungarian-only for now; add `{ code: 'en', name: 'English' }` here to offer English (the dictionary exists). */
export const UI_LANGUAGES = [{ code: 'hu', name: 'Magyar' }];

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      uiLanguage: 'hu',
      titleModes: DEFAULT_TITLE_MODES,
      themeMode: 'light',
      libraryView: 'grid',
      libraryCategory: 'movie',
      analyticsConsent: false,
      installId: uuid(),
      setUiLanguage: (uiLanguage) => set({ uiLanguage }),
      setTitleMode: (category, mode) => set((s) => ({ titleModes: { ...s.titleModes, [category]: mode } })),
      setThemeMode: (themeMode) => set({ themeMode }),
      setLibraryView: (libraryView) => set({ libraryView }),
      setLibraryCategory: (libraryCategory) => set({ libraryCategory }),
      setAnalyticsConsent: (analyticsConsent) => set({ analyticsConsent }),
    }),
    {
      name: 'omnishelf-settings-v1',
      version: 4,
      storage: createJSONStorage(() => AsyncStorage),
      // v3: light became the default look; earlier installs had dark as an implicit default.
      // v4: Hungarian interface by default, per-category title modes replace the single title language.
      migrate: (s, version) => {
        let next = { ...(s as Partial<SettingsState> & { titleLanguage?: string }) };
        if (version < 3) next.themeMode = 'light';
        if (version < 4) {
          delete next.titleLanguage;
          next = { ...next, uiLanguage: 'hu', titleModes: DEFAULT_TITLE_MODES };
        }
        return next as SettingsState;
      },
    },
  ),
);

/** Title display preferences (stable object between renders unless a setting changes). */
export function useTitlePrefs(): TitlePrefs {
  const ui = useSettings((s) => s.uiLanguage);
  const modes = useSettings((s) => s.titleModes);
  return useMemo(() => ({ ui, modes }), [ui, modes]);
}
