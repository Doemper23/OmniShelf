import { ScrollView, Text, View } from 'react-native';
import { Chip, Muted, Segmented } from '@/components/ui';
import { t } from '@/i18n';
import { TITLE_LANGUAGES } from '@/lib/languages';
import { ThemeMode, useSettings } from '@/store/settings';
import { space, type, useTheme } from '@/theme';

export default function SettingsScreen() {
  const p = useTheme();
  const { titleLanguage, setTitleLanguage, themeMode, setThemeMode } = useSettings();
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

      <Text style={{ ...type.overline, color: p.textMuted, marginTop: space(6) }}>{t('profile.titleLanguage')}</Text>
      <Muted>{t('settings.titleLanguageHelp')}</Muted>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2) }}>
        {TITLE_LANGUAGES.map((l) => (
          <Chip key={l.code} label={l.name} active={titleLanguage === l.code} onPress={() => setTitleLanguage(l.code)} />
        ))}
      </View>
    </ScrollView>
  );
}
