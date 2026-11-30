import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { TITLE_LANGUAGE_CODES } from '@/lib/languages';
import { deviceLanguage } from '@/lib/search';
import { uuid } from '@/lib/id';

export type ThemeMode = 'system' | 'dark' | 'light';
export type LibraryView = 'grid' | 'list';

interface SettingsState {
  /** Language used to display titles when a variant is known. */
  titleLanguage: string;
  themeMode: ThemeMode;
  libraryView: LibraryView;
  /** GDPR: anonymous analytics are opt-in. */
  analyticsConsent: boolean;
  /** Random, non-personal install id used only for anonymous analytics. */
  installId: string;
  setTitleLanguage: (lang: string) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setLibraryView: (view: LibraryView) => void;
  setAnalyticsConsent: (on: boolean) => void;
}

const initialLang = () => {
  const d = deviceLanguage();
  return TITLE_LANGUAGE_CODES.includes(d) ? d : 'en';
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      titleLanguage: initialLang(),
      themeMode: 'light',
      libraryView: 'grid',
      analyticsConsent: false,
      installId: uuid(),
      setTitleLanguage: (titleLanguage) => set({ titleLanguage }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setLibraryView: (libraryView) => set({ libraryView }),
      setAnalyticsConsent: (analyticsConsent) => set({ analyticsConsent }),
    }),
    {
      name: 'omnishelf-settings-v1',
      version: 3,
      storage: createJSONStorage(() => AsyncStorage),
      // v3: light became the default look; earlier installs had dark as an implicit default.
      migrate: (s, version) => (version < 3 ? { ...(s as SettingsState), themeMode: 'light' } : s) as SettingsState,
    },
  ),
);

export const useTitleLanguage = () => useSettings((s) => s.titleLanguage);
