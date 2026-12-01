import { Redirect } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { PasswordMeter } from '@/components/AuthPanel';
import { Button, Input, Muted, Overline } from '@/components/ui';
import { t, TKey } from '@/i18n';
import { authErrorKey, checkPassword, isValidEmail, isValidUsername, normalizeUsername } from '@/lib/authValidation';
import { hasPasswordLogin, useAuth } from '@/store/auth';
import { radius, space, type, useTheme, webOnly } from '@/theme';

/** Edit profile + email & password. Only reachable when signed in. */
export default function AccountScreen() {
  const user = useAuth((s) => s.user);
  if (!user) return <Redirect href="/profile" />;
  return (
    <ScrollView contentContainerStyle={{ padding: space(5), paddingBottom: space(16), gap: space(8) }} keyboardShouldPersistTaps="handled">
      <ProfileForm />
      <EmailForm />
      <PasswordForm />
    </ScrollView>
  );
}

function useStatus() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const msg = await fn();
      if (msg) setInfo(msg);
    } catch (e) {
      setError(e instanceof Error && e.message.startsWith('!') ? e.message.slice(1) : t(`auth.errors.${authErrorKey(e)}` as TKey));
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, info, run };
}

function Feedback({ error, info }: { error: string | null; info: string | null }) {
  const p = useTheme();
  if (error) return <Text style={{ ...type.label, color: p.danger }}>{error}</Text>;
  if (info) return <Text style={{ ...type.label, color: p.success }}>{info}</Text>;
  return null;
}

const fail = (msg: string) => new Error('!' + msg);

function ProfileForm() {
  const p = useTheme();
  const profile = useAuth((s) => s.profile);
  const [name, setName] = useState(profile?.displayName ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const s = useStatus();

  const save = () =>
    s.run(async () => {
      if (!name.trim()) throw fail(t('auth.nameRequired'));
      const u = normalizeUsername(username);
      if (u) {
        if (!isValidUsername(u)) throw fail(t('account.usernameInvalid'));
        if (u !== profile?.username && !(await useAuth.getState().usernameAvailable(u))) throw fail(t('account.usernameTaken'));
      }
      await useAuth.getState().updateProfile({ displayName: name, username: u || undefined, bio });
      return t('account.saved');
    });

  return (
    <View style={{ gap: space(3) }}>
      <Overline>{t('account.profileTitle')}</Overline>
      <Field label={t('auth.displayName')}>
        <Input value={name} onChangeText={setName} placeholder={t('auth.displayNamePlaceholder')} maxLength={60} icon="person-outline" />
      </Field>
      <Field label={t('account.username')}>
        <Input value={username} onChangeText={(v) => setUsername(v.toLowerCase())} placeholder={t('account.usernamePlaceholder')} autoCapitalize="none" maxLength={25} icon="at-outline" />
      </Field>
      <Field label={t('account.bio')}>
        <TextInput
          value={bio}
          onChangeText={setBio}
          placeholder={t('account.bioPlaceholder')}
          placeholderTextColor={p.textFaint}
          multiline
          maxLength={280}
          style={[{ minHeight: 88, backgroundColor: p.surfaceAlt, borderRadius: radius.md, padding: space(4), color: p.text, ...type.body, textAlignVertical: 'top' }, webOnly({ outlineStyle: 'none' } as object)]}
        />
        <Text style={{ ...type.caption, color: p.textFaint, alignSelf: 'flex-end' }}>{bio.length}/280</Text>
      </Field>
      <Button label={t('common.save')} onPress={() => void save()} loading={s.busy} />
      <Feedback error={s.error} info={s.info} />
    </View>
  );
}

function EmailForm() {
  const user = useAuth((s) => s.user)!;
  const [email, setEmail] = useState('');
  const s = useStatus();
  return (
    <View style={{ gap: space(3) }}>
      <Overline>{t('account.changeEmail')}</Overline>
      <Muted style={{ fontSize: 14 }}>{user.email}</Muted>
      {user.newEmail ? <Muted style={{ fontSize: 13 }}>{t('account.emailPending', { email: user.newEmail })}</Muted> : null}
      <Input value={email} onChangeText={setEmail} placeholder={t('account.newEmail')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" icon="mail-outline" />
      <Button
        label={t('account.changeEmail')}
        variant="secondary"
        disabled={!isValidEmail(email) || email.trim() === user.email}
        loading={s.busy}
        onPress={() =>
          void s.run(async () => {
            await useAuth.getState().updateEmail(email);
            const pending = email.trim();
            setEmail('');
            return t('account.emailPending', { email: pending });
          })
        }
      />
      <Feedback error={s.error} info={s.info} />
    </View>
  );
}

function PasswordForm() {
  const user = useAuth((u) => u.user)!;
  // Social-only accounts have no password yet: they can set one (no current password to confirm).
  const needsCurrent = hasPasswordLogin(user);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const s = useStatus();
  return (
    <View style={{ gap: space(3) }}>
      <Overline>{needsCurrent ? t('account.changePassword') : t('account.setPassword')}</Overline>
      {!needsCurrent ? <Muted style={{ fontSize: 13 }}>{t('account.socialOnly', { providers: user.providers.map((x) => x[0].toUpperCase() + x.slice(1)).join(', ') })}</Muted> : null}
      {needsCurrent ? (
        <Input value={current} onChangeText={setCurrent} placeholder={t('auth.currentPassword')} secureTextEntry autoComplete="current-password" icon="lock-closed-outline" />
      ) : null}
      <Input value={next} onChangeText={setNext} placeholder={t('auth.newPassword')} secureTextEntry autoComplete="new-password" icon="lock-open-outline" />
      <PasswordMeter password={next} />
      <Input value={confirm} onChangeText={setConfirm} placeholder={t('auth.confirmPassword')} secureTextEntry autoComplete="new-password" icon="lock-open-outline" />
      <Button
        label={needsCurrent ? t('account.changePassword') : t('account.setPassword')}
        variant="secondary"
        disabled={(needsCurrent && !current) || !next}
        loading={s.busy}
        onPress={() =>
          void s.run(async () => {
            if (!checkPassword(next).ok) throw fail(t('auth.pw.rules'));
            if (next !== confirm) throw fail(t('auth.pw.mismatch'));
            await useAuth.getState().updatePassword(next, needsCurrent ? current : undefined);
            setCurrent('');
            setNext('');
            setConfirm('');
            return t('account.passwordChanged');
          })
        }
      />
      <Feedback error={s.error} info={s.info} />
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const p = useTheme();
  return (
    <View style={{ gap: space(1.5) }}>
      <Text style={{ ...type.label, color: p.textMuted }}>{label}</Text>
      {children}
    </View>
  );
}
