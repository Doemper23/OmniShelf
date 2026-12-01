import { router } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { AuthPanel } from '@/components/AuthPanel';
import { Button, Card, Icon, ListRow, Muted, Overline } from '@/components/ui';
import { formatDate, t } from '@/i18n';
import { initials } from '@/lib/authValidation';
import { hasBackend } from '@/lib/backend';
import { confirmAction } from '@/lib/confirm';
import { hash } from '@/lib/physical';
import { signOutSafely } from '@/lib/session';
import { TITLE_LANGUAGES } from '@/lib/languages';
import { MONETIZATION_ENABLED } from '@/lib/monetization';
import { syncNow, useSync } from '@/lib/sync';
import { useAuth } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { hairline, radius, space, TAB_BAR_SPACE, type, useTheme } from '@/theme';

export default function ProfileScreen() {
  const p = useTheme();
  const user = useAuth((s) => s.user);
  const ready = useAuth((s) => s.ready);

  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: space(5), paddingTop: space(2), paddingBottom: TAB_BAR_SPACE, gap: space(6) }} keyboardShouldPersistTaps="handled">
      {!hasBackend ? (
        <Card>
          <Muted>{t('profile.backendMissing')}</Muted>
        </Card>
      ) : user ? (
        <SignedIn />
      ) : ready ? (
        <View style={{ gap: space(4) }}>
          <View style={{ gap: space(2) }}>
            <Text style={{ ...type.title, color: p.text }}>{t('auth.title')}</Text>
            <Muted>{t('auth.subtitle')}</Muted>
          </View>
          <AuthPanel />
          <View style={{ flexDirection: 'row', gap: space(2), alignItems: 'flex-start' }}>
            <Icon name="phone-portrait-outline" size={16} color={p.textFaint} />
            <Text style={{ ...type.caption, color: p.textMuted, flex: 1, lineHeight: 18 }}>{t('auth.localNote')}</Text>
          </View>
        </View>
      ) : null}

      <AppSettings />
    </ScrollView>
  );
}

function SignedIn() {
  const p = useTheme();
  const user = useAuth((s) => s.user)!;
  const profile = useAuth((s) => s.profile);
  const sync = useSync();
  const items = useShelf((s) => s.items);
  const collections = useShelf((s) => s.collections);
  const stats = useMemo(() => {
    const all = Object.values(items);
    return {
      items: all.length,
      completed: all.filter((i) => i.status === 'completed').length,
      owned: all.filter((i) => i.owned).length,
      lists: Object.values(collections).filter((c) => c.kind === 'list').length,
    };
  }, [items, collections]);
  const name = profile?.displayName || user.email?.split('@')[0] || '';
  const hue = hash(user.id) % 360;
  const since = profile?.createdAt ?? user.createdAt;

  return (
    <View style={{ gap: space(5) }}>
      <View style={{ alignItems: 'center', gap: space(2), paddingTop: space(2) }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: `hsl(${hue}, 55%, ${p.scheme === 'dark' ? 30 : 88}%)`, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ ...type.title, fontSize: 30, color: `hsl(${hue}, 60%, ${p.scheme === 'dark' ? 85 : 28}%)` }}>{initials(profile?.displayName, user.email)}</Text>
        </View>
        <Text style={{ ...type.title, color: p.text, marginTop: space(1) }}>{name}</Text>
        <Text style={{ ...type.body, color: p.textMuted }}>{profile?.username ? `@${profile.username}` : user.email}</Text>
        {profile?.bio ? <Text style={{ ...type.body, color: p.text, textAlign: 'center', marginTop: space(1), maxWidth: 360 }}>{profile.bio}</Text> : null}
        {since ? <Text style={{ ...type.caption, color: p.textFaint }}>{t('account.memberSince', { date: formatDate(new Date(since).getTime()) })}</Text> : null}
        <Button label={t('account.editProfile')} small variant="secondary" icon="create-outline" onPress={() => router.push('/account')} style={{ marginTop: space(2) }} />
      </View>

      <View style={{ flexDirection: 'row', borderTopWidth: hairline, borderBottomWidth: hairline, borderColor: p.border, paddingVertical: space(4) }}>
        {(['items', 'completed', 'owned', 'lists'] as const).map((k) => (
          <View key={k} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
            <Text style={{ ...type.heading, fontSize: 20, color: p.text, fontVariant: ['tabular-nums'] }}>{stats[k]}</Text>
            <Text style={{ ...type.caption, color: p.textMuted }}>{t(`account.stats.${k}`)}</Text>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
        <Icon name={sync.status === 'error' ? 'cloud-offline-outline' : 'cloud-done-outline'} size={18} color={sync.status === 'error' ? p.danger : p.textMuted} />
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

      <View>
        <Overline>{t('account.profileTitle')}</Overline>
        <ListRow icon="person-outline" label={t('account.editProfile')} onPress={() => router.push('/account')} />
        <ListRow icon="key-outline" label={t('account.security')} value={user.email} onPress={() => router.push('/account')} />
        <ListRow icon="log-out-outline" label={t('profile.signOut')} onPress={() => confirmAction(t('profile.signOutConfirm'), () => void signOutSafely(), t('profile.signOut'))} last />
      </View>
    </View>
  );
}

function AppSettings() {
  const p = useTheme();
  const lang = useSettings((s) => s.titleLanguage);
  const theme = useSettings((s) => s.themeMode);
  return (
    <View style={{ gap: space(4) }}>
      <View>
        <Overline>{t('account.app')}</Overline>
        <ListRow icon="contrast-outline" label={t('profile.appearance')} value={t(`settings.theme${theme[0].toUpperCase()}${theme.slice(1)}` as 'settings.themeDark')} onPress={() => router.push('/settings')} />
        <ListRow icon="language-outline" label={t('profile.titleLanguage')} value={TITLE_LANGUAGES.find((l) => l.code === lang)?.name} onPress={() => router.push('/settings')} />
        <ListRow icon="swap-horizontal-outline" label={t('profile.importExport')} onPress={() => router.push('/import-export')} />
        <ListRow icon="shield-checkmark-outline" label={t('profile.privacy')} onPress={() => router.push('/privacy')} last />
      </View>
      {MONETIZATION_ENABLED ? null : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(4), borderRadius: radius.lg, borderWidth: hairline * 2, borderColor: p.border }}>
          <Icon name="sparkles-outline" size={18} color={p.text} />
          <Text style={{ ...type.label, color: p.text, flex: 1 }}>{t('pro.title')}</Text>
          <Text style={{ ...type.caption, color: p.textFaint }}>{t('pro.comingSoon')}</Text>
        </View>
      )}
    </View>
  );
}
