import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { TITLE_LANGUAGE_CODES } from '@/lib/languages';
import { deviceLanguage } from '@/lib/search';

interface SettingsState {
  /** Language used to display titles when a variant is known. */
  titleLanguage: string;
  setTitleLanguage: (lang: string) => void;
}

const initialLang = () => {
  const d = deviceLanguage();
  return TITLE_LANGUAGE_CODES.includes(d) ? d : 'en';
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      titleLanguage: initialLang(),
      setTitleLanguage: (titleLanguage) => set({ titleLanguage }),
    }),
    { name: 'omnishelf-settings-v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

export const useTitleLanguage = () => useSettings((s) => s.titleLanguage);
