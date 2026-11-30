import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView } from 'react-native';
import { AuthPanel } from '@/components/AuthPanel';
import { Muted } from '@/components/ui';
import { t } from '@/i18n';
import { hasBackend } from '@/lib/backend';
import { useAuth } from '@/store/auth';
import { space } from '@/theme';

/** Modal entry point to the account flow (e.g. from other screens). */
export default function AuthScreen() {
  const user = useAuth((s) => s.user);
  const { mode } = useLocalSearchParams<{ mode?: 'signIn' | 'signUp' }>();

  useEffect(() => {
    if (user) router.back();
  }, [user]);

  if (!hasBackend) return <Muted style={{ padding: space(5) }}>{t('profile.backendMissing')}</Muted>;
  return (
    <ScrollView contentContainerStyle={{ padding: space(5), gap: space(4) }} keyboardShouldPersistTaps="handled">
      <Muted>{t('auth.subtitle')}</Muted>
      <AuthPanel initialMode={mode === 'signUp' ? 'signUp' : 'signIn'} />
    </ScrollView>
  );
}
