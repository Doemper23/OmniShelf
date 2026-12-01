import { ScrollView, Text, View } from 'react-native';
import { Chip, Muted, Segmented } from '@/components/ui';
import { categoryLabel, t } from '@/i18n';
import { TITLE_MODES } from '@/lib/languages';
import { ThemeMode, UI_LANGUAGES, useSettings } from '@/store/settings';
import { CATEGORIES } from '@/types';
import { space, type, useTheme } from '@/theme';

export default function SettingsScreen() {
  const p = useTheme();
  const { uiLanguage, setUiLanguage, titleModes, setTitleMode, themeMode, setThemeMode } = useSettings();
  return (
    <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(12), gap: space(3) }}>
      <Text style={{ ...type.overline, color: p.textMuted }}>{t('settings.theme')}</Text>
      <Segmented<ThemeMode>
        value={themeMode}
        onChange={setThemeMode}
        options={[
          { value: 'light', label: t('settings.themeLight') },
          { value: 'dark', label: t('settings.themeDark') },
          { value: 'system', label: t('settings.themeSystem') },
        ]}
      />

      {UI_LANGUAGES.length > 1 ? (
        <>
      <Text style={{ ...type.overline, color: p.textMuted, marginTop: space(6) }}>{t('settings.uiLanguage')}</Text>
      <Segmented<string>
        value={uiLanguage}
        onChange={setUiLanguage}
        options={UI_LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
      />

        </>
      ) : null}

      <Text style={{ ...type.overline, color: p.textMuted, marginTop: space(6) }}>{t('settings.titleModes')}</Text>
      <Muted>{t('settings.titleModesHelp')}</Muted>
      {CATEGORIES.map((c) => (
        <View key={c} style={{ gap: space(2) }}>
          <Text style={{ ...type.label, color: p.text }}>{categoryLabel(c, true)}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
            {TITLE_MODES.map((m) => (
              <Chip
                key={m}
                label={m === 'app' ? (UI_LANGUAGES.find((l) => l.code === uiLanguage)?.name ?? t('settings.mode.app')) : t(`settings.mode.${m}` as 'settings.mode.en')}
                active={titleModes[c] === m}
                onPress={() => setTitleMode(c, m)}
              />
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
