import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, Text, View } from 'react-native';
import { Button, Input, Muted } from '@/components/ui';
import { t } from '@/i18n';
import { hasBackend } from '@/lib/backend';
import { useAuth } from '@/store/auth';
import { space, type, useTheme } from '@/theme';

export default function AuthScreen() {
  const p = useTheme();
  const user = useAuth((s) => s.user);
  const [mode, setMode] = useState<'signIn' | 'signUp'>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (user) router.back();
  }, [user]);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setError(null);
    setInfo(null);
    setBusy(key);
    try {
      const needsConfirm = await fn();
      if (needsConfirm === true) setInfo(t('auth.checkEmail'));
    } catch (e) {
      // User cancelled the native Apple sheet: not an error.
      if (!(e instanceof Error && /cancel/i.test(e.message))) setError(e instanceof Error ? e.message : t('errors.generic'));
    } finally {
      setBusy(null);
    }
  };

  if (!hasBackend) return <Muted style={{ padding: space(4) }}>{t('profile.backendMissing')}</Muted>;

  const { signInEmail, signUpEmail, signInApple, signInGoogle } = useAuth.getState();

  return (
    <ScrollView contentContainerStyle={{ padding: space(5), gap: space(3) }} keyboardShouldPersistTaps="handled">
      <Text style={{ ...type.title, color: p.text }}>{t('auth.title')}</Text>
      <Muted>{t('auth.subtitle')}</Muted>

      <View style={{ gap: space(2), marginTop: space(3) }}>
        {Platform.OS === 'ios' ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={p.scheme === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={12}
            style={{ height: 50 }}
            onPress={() => void run('apple', signInApple)}
          />
        ) : (
          <Button label={t('auth.apple')} icon="logo-apple" variant="secondary" loading={busy === 'apple'} onPress={() => void run('apple', signInApple)} />
        )}
        <Button label={t('auth.google')} icon="logo-google" variant="secondary" loading={busy === 'google'} onPress={() => void run('google', signInGoogle)} />
      </View>

      <Text style={{ ...type.caption, color: p.textFaint, textAlign: 'center', marginVertical: space(2) }}>{t('auth.or')}</Text>

      <Input value={email} onChangeText={setEmail} placeholder={t('auth.email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" icon="mail-outline" />
      <Input
        value={password}
        onChangeText={setPassword}
        placeholder={t('auth.password')}
        secureTextEntry
        autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
        icon="lock-closed-outline"
      />
      <Button
        label={mode === 'signIn' ? t('auth.signIn') : t('auth.signUp')}
        loading={busy === 'email'}
        disabled={!email || password.length < 6}
        onPress={() => void run('email', () => (mode === 'signIn' ? signInEmail(email.trim(), password) : signUpEmail(email.trim(), password)))}
      />
      <Button
        label={mode === 'signIn' ? t('auth.switchToSignUp') : t('auth.switchToSignIn')}
        variant="ghost"
        small
        onPress={() => setMode(mode === 'signIn' ? 'signUp' : 'signIn')}
      />

      {error ? <Text style={{ ...type.label, color: p.danger }}>{error}</Text> : null}
      {info ? <Text style={{ ...type.label, color: p.success }}>{info}</Text> : null}
      <Text style={{ ...type.caption, color: p.textFaint, textAlign: 'center', marginTop: space(4) }}>{t('auth.terms')}</Text>
    </ScrollView>
  );
}
