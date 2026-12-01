import { useState } from 'react';
import { Platform, Pressable, Switch, Text, View } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { t, TKey } from '@/i18n';
import { authErrorKey, checkPassword, isValidEmail } from '@/lib/authValidation';
import { OAUTH_PROVIDERS, useAuth } from '@/store/auth';
import { hairline, radius, space, type, useTheme } from '@/theme';
import { Button, Icon, Input, Muted, Segmented } from './ui';

type Mode = 'signIn' | 'signUp' | 'forgot' | 'checkEmail';

/** Strength bar + rule hint for new passwords. */
export function PasswordMeter({ password }: { password: string }) {
  const p = useTheme();
  const c = checkPassword(password);
  if (!password) return <Text style={{ ...type.caption, color: p.textFaint }}>{t('auth.pw.rules')}</Text>;
  const labels = ['', t('auth.pw.weak'), t('auth.pw.fair'), t('auth.pw.good'), t('auth.pw.strong')];
  const color = c.score <= 1 ? p.danger : c.score === 2 ? p.warning : p.success;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i <= c.score ? color : p.surfaceAlt }} />
        ))}
      </View>
      <Text style={{ ...type.caption, color: c.ok ? p.textMuted : p.danger }}>{c.ok ? labels[c.score] : t('auth.pw.rules')}</Text>
    </View>
  );
}

function PasswordInput(props: { value: string; onChangeText: (v: string) => void; placeholder: string; autoComplete: 'current-password' | 'new-password'; onSubmitEditing?: () => void }) {
  const p = useTheme();
  const [visible, setVisible] = useState(false);
  return (
    <Input
      {...props}
      secureTextEntry={!visible}
      icon="lock-closed-outline"
      autoCapitalize="none"
      textContentType={props.autoComplete === 'new-password' ? 'newPassword' : 'password'}
      right={
        <Pressable onPress={() => setVisible((v) => !v)} hitSlop={10} accessibilityLabel={visible ? 'Hide password' : 'Show password'}>
          <Icon name={visible ? 'eye-off-outline' : 'eye-outline'} size={18} color={p.textFaint} />
        </Pressable>
      }
    />
  );
}

/**
 * Email + password sign in / sign up, password reset request and the
 * "check your inbox" step. Social buttons appear only for configured providers.
 */
export function AuthPanel({ initialMode = 'signIn' }: { initialMode?: 'signIn' | 'signUp' }) {
  const p = useTheme();
  const auth = useAuth.getState();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const run = async (key: string, fn: () => Promise<void>) => {
    setError(null);
    setInfo(null);
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      if (!(e instanceof Error && /cancel/i.test(e.message))) setError(t(`auth.errors.${authErrorKey(e)}` as TKey));
    } finally {
      setBusy(null);
    }
  };

  const emailOk = isValidEmail(email);
  const pw = checkPassword(password);

  const submitSignIn = () => {
    if (!emailOk) return setError(t('auth.invalidEmail'));
    void run('email', () => auth.signInEmail(email, password, remember));
  };
  const submitSignUp = () => {
    if (!name.trim()) return setError(t('auth.nameRequired'));
    if (!emailOk) return setError(t('auth.invalidEmail'));
    if (!pw.ok) return setError(t('auth.pw.rules'));
    if (password !== confirm) return setError(t('auth.pw.mismatch'));
    void run('email', async () => {
      const needsConfirm = await auth.signUpEmail(email, password, name, remember);
      if (needsConfirm) setMode('checkEmail');
    });
  };

  if (mode === 'checkEmail') {
    return (
      <View style={{ gap: space(3) }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: hairline * 2, borderColor: p.border, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="mail-unread-outline" size={24} />
        </View>
        <Text style={{ ...type.title, color: p.text }}>{t('auth.checkEmailTitle')}</Text>
        <Muted>{t('auth.checkEmail', { email: email.trim() })}</Muted>
        <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(2) }}>
          <Button label={t('auth.resend')} variant="secondary" small loading={busy === 'resend'} onPress={() => void run('resend', async () => { await auth.resendConfirmation(email); setInfo(t('auth.resent')); })} />
          <Button label={t('auth.backToSignIn')} variant="ghost" small onPress={() => setMode('signIn')} />
        </View>
        {error ? <Text style={{ ...type.label, color: p.danger }}>{error}</Text> : null}
        {info ? <Text style={{ ...type.label, color: p.success }}>{info}</Text> : null}
      </View>
    );
  }

  if (mode === 'forgot') {
    return (
      <View style={{ gap: space(3) }}>
        <Text style={{ ...type.title, color: p.text }}>{t('auth.forgotTitle')}</Text>
        <Muted>{t('auth.forgotBody')}</Muted>
        <Input value={email} onChangeText={setEmail} placeholder={t('auth.email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" icon="mail-outline" />
        <Button
          label={t('auth.sendReset')}
          loading={busy === 'reset'}
          disabled={!emailOk}
          onPress={() => void run('reset', async () => { await auth.requestPasswordReset(email); setInfo(t('auth.resetSent', { email: email.trim() })); })}
        />
        <Button label={t('auth.backToSignIn')} variant="ghost" small onPress={() => setMode('signIn')} />
        {error ? <Text style={{ ...type.label, color: p.danger }}>{error}</Text> : null}
        {info ? <Text style={{ ...type.label, color: p.success }}>{info}</Text> : null}
      </View>
    );
  }

  return (
    <View style={{ gap: space(3) }}>
      <Segmented<'signIn' | 'signUp'>
        value={mode}
        onChange={(m) => { setMode(m); setError(null); }}
        options={[
          { value: 'signIn', label: t('auth.signInTab') },
          { value: 'signUp', label: t('auth.signUpTab') },
        ]}
      />

      {OAUTH_PROVIDERS.length ? (
        <View style={{ gap: space(2), marginTop: space(1) }}>
          {OAUTH_PROVIDERS.includes('apple') ? (
            Platform.OS === 'ios' ? (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={p.scheme === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={radius.pill}
                style={{ height: 48 }}
                onPress={() => void run('apple', auth.signInApple)}
              />
            ) : (
              <Button label={t('auth.apple')} icon="logo-apple" variant="secondary" loading={busy === 'apple'} onPress={() => void run('apple', auth.signInApple)} />
            )
          ) : null}
          {OAUTH_PROVIDERS.includes('google') ? (
            <Button label={t('auth.google')} icon="logo-google" variant="secondary" loading={busy === 'google'} onPress={() => void run('google', auth.signInGoogle)} />
          ) : null}
          <Text style={{ ...type.caption, color: p.textFaint, textAlign: 'center' }}>{t('auth.or')}</Text>
        </View>
      ) : null}

      {mode === 'signUp' ? (
        <Input value={name} onChangeText={setName} placeholder={t('auth.displayNamePlaceholder')} autoComplete="name" icon="person-outline" />
      ) : null}
      <Input value={email} onChangeText={setEmail} placeholder={t('auth.email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" icon="mail-outline" />
      <PasswordInput
        value={password}
        onChangeText={setPassword}
        placeholder={t('auth.password')}
        autoComplete={mode === 'signUp' ? 'new-password' : 'current-password'}
        onSubmitEditing={mode === 'signIn' ? submitSignIn : undefined}
      />
      {mode === 'signUp' ? (
        <>
          <PasswordMeter password={password} />
          <PasswordInput value={confirm} onChangeText={setConfirm} placeholder={t('auth.confirmPassword')} autoComplete="new-password" onSubmitEditing={submitSignUp} />
        </>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3), marginTop: space(1) }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ ...type.label, color: p.text }}>{t('auth.stay')}</Text>
          <Text style={{ ...type.caption, color: p.textMuted, lineHeight: 16 }}>{t('auth.stayHelp')}</Text>
        </View>
        <Switch value={remember} onValueChange={setRemember} trackColor={{ true: p.ink, false: p.border }} accessibilityLabel={t('auth.stay')} />
      </View>

      <Button
        label={mode === 'signIn' ? t('auth.signIn') : t('auth.signUp')}
        loading={busy === 'email'}
        disabled={!email || !password}
        onPress={mode === 'signIn' ? submitSignIn : submitSignUp}
        style={{ marginTop: space(1) }}
      />
      {mode === 'signIn' ? <Button label={t('auth.forgot')} variant="ghost" small onPress={() => { setMode('forgot'); setError(null); }} /> : null}

      {error ? <Text style={{ ...type.label, color: p.danger }}>{error}</Text> : null}
      <Text style={{ ...type.caption, color: p.textFaint, textAlign: 'center' }}>{t('auth.terms')}</Text>
    </View>
  );
}
