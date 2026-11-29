import { router } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Icon, ListRow, Muted } from '@/components/ui';
import { t } from '@/i18n';
import { hasBackend } from '@/lib/backend';
import { TITLE_LANGUAGES } from '@/lib/languages';
import { MONETIZATION_ENABLED } from '@/lib/monetization';
import { syncNow, useSync } from '@/lib/sync';
import { useAuth } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { radius, space, type, useTheme } from '@/theme';

export default function ProfileScreen() {
  const p = useTheme();
  const user = useAuth((s) => s.user);
  const sync = useSync();
  const count = useShelf((s) => Object.keys(s.items).length);
  const lists = useShelf((s) => Object.values(s.collections).filter((c) => c.kind === 'list').length);
  const lang = useSettings((s) => s.titleLanguage);
  const theme = useSettings((s) => s.themeMode);

  return (
    <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(12), gap: space(4) }}>
      <Card style={{ gap: space(3) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: p.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={user ? 'person' : 'person-outline'} size={24} color={p.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ ...type.heading, color: p.text }} numberOfLines={1}>
              {user?.email ?? t('app.name')}
            </Text>
            <Text style={{ ...type.caption, color: p.textMuted, marginTop: 2 }}>
              {t('common.items', { count })} · {lists} {t('tabs.lists').toLowerCase()}
            </Text>
          </View>
        </View>

        {!hasBackend ? (
          <Muted style={{ fontSize: 13 }}>{t('profile.backendMissing')}</Muted>
        ) : user ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
            <Icon
              name={sync.status === 'error' ? 'cloud-offline-outline' : 'cloud-done-outline'}
              size={18}
              color={sync.status === 'error' ? p.danger : p.success}
            />
            <Text style={{ ...type.caption, color: sync.status === 'error' ? p.danger : p.textMuted, flex: 1 }} numberOfLines={2}>
              {sync.status === 'syncing'
                ? t('profile.syncing')
                : sync.status === 'error'
                  ? t('profile.syncError', { message: sync.error ?? '' })
                  : sync.lastSyncedAt
                    ? t('profile.syncedAt', { time: new Date(sync.lastSyncedAt).toLocaleTimeString() })
                    : ''}
            </Text>
            <Button label={t('profile.sync')} small variant="secondary" icon="sync" onPress={() => void syncNow()} loading={sync.status === 'syncing'} />
          </View>
        ) : (
          <>
            <Muted style={{ fontSize: 13 }}>{t('profile.localOnly')}</Muted>
            <Button label={t('profile.signIn')} icon="log-in-outline" onPress={() => router.push('/auth')} />
          </>
        )}
      </Card>

      <Card style={{ paddingVertical: space(1) }}>
        <ListRow icon="color-palette-outline" label={t('profile.appearance')} value={t(`settings.theme${theme[0].toUpperCase()}${theme.slice(1)}` as 'settings.themeDark')} onPress={() => router.push('/settings')} />
        <ListRow icon="language-outline" label={t('profile.titleLanguage')} value={TITLE_LANGUAGES.find((l) => l.code === lang)?.name} onPress={() => router.push('/settings')} />
        <ListRow icon="swap-horizontal-outline" label={t('profile.importExport')} onPress={() => router.push('/import-export')} />
        <ListRow icon="shield-checkmark-outline" label={t('profile.privacy')} onPress={() => router.push('/privacy')} />
      </Card>

      {MONETIZATION_ENABLED ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2), padding: space(4), borderRadius: radius.lg, backgroundColor: p.accentSoft }}>
          <Icon name="sparkles" size={18} color={p.accent} />
          <Text style={{ ...type.label, color: p.accent, flex: 1 }}>{t('pro.title')}</Text>
          <Text style={{ ...type.caption, color: p.accent }}>{t('pro.comingSoon')}</Text>
        </View>
      )}

      {user ? <Button label={t('profile.signOut')} variant="ghost" onPress={() => void useAuth.getState().signOut()} /> : null}
    </ScrollView>
  );
}
