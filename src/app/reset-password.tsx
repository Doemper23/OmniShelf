import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { PasswordMeter } from '@/components/AuthPanel';
import { Button, Input, Muted } from '@/components/ui';
import { t, TKey } from '@/i18n';
import { authErrorKey, checkPassword } from '@/lib/authValidation';
import { useAuth } from '@/store/auth';
import { space, type, useTheme } from '@/theme';

/**
 * Landing page of the password-reset email. The link's one-time code is exchanged
 * for a session at startup (store/auth init), so here the user only sets the new password.
 */
export default function ResetPasswordScreen() {
  const p = useTheme();
  const user = useAuth((s) => s.user);
  const ready = useAuth((s) => s.ready);
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (ready && !user) {
    return (
      <ScrollView contentContainerStyle={{ padding: space(5), gap: space(3) }}>
        <Muted>{t('auth.resetInvalid')}</Muted>
        <Button label={t('auth.backToSignIn')} variant="secondary" onPress={() => router.replace('/profile')} />
      </ScrollView>
    );
  }

  const submit = async () => {
    setError(null);
    if (!checkPassword(next).ok) return setError(t('auth.pw.rules'));
    if (next !== confirm) return setError(t('auth.pw.mismatch'));
    setBusy(true);
    try {
      await useAuth.getState().updatePassword(next);
      router.replace('/profile');
    } catch (e) {
      setError(t(`auth.errors.${authErrorKey(e)}` as TKey));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: space(5), gap: space(3) }} keyboardShouldPersistTaps="handled">
      <Text style={{ ...type.title, color: p.text }}>{t('auth.resetTitle')}</Text>
      {user?.email ? <Muted>{t('auth.resetBody', { email: user.email })}</Muted> : null}
      <Input value={next} onChangeText={setNext} placeholder={t('auth.newPassword')} secureTextEntry autoComplete="new-password" icon="lock-open-outline" />
      <PasswordMeter password={next} />
      <Input value={confirm} onChangeText={setConfirm} placeholder={t('auth.confirmPassword')} secureTextEntry autoComplete="new-password" icon="lock-open-outline" onSubmitEditing={() => void submit()} />
      <Button label={t('common.save')} loading={busy} disabled={!next || !confirm} onPress={() => void submit()} />
      {error ? <Text style={{ ...type.label, color: p.danger }}>{error}</Text> : null}
    </ScrollView>
  );
}
