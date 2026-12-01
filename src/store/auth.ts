import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { track } from '@/lib/analytics';
import { normalizeUsername } from '@/lib/authValidation';
import { callFunction, hasBackend, setNextSignInRemember, supabase } from '@/lib/backend';
import { claimLibrary } from '@/lib/ownership';

export interface AuthUser {
  id: string;
  email?: string;
  /** Pending address after an email change, until confirmed. */
  newEmail?: string;
  createdAt?: string;
  /** Sign-in methods linked to the account: 'email', 'google', 'apple'. */
  providers: string[];
}

export interface Profile {
  displayName?: string;
  username?: string;
  bio?: string;
  createdAt?: string;
}

/** Social providers are opt-in: list them once they are configured in Supabase Auth. */
export type OAuthProvider = 'apple' | 'google';
export const OAUTH_PROVIDERS: OAuthProvider[] = (process.env.EXPO_PUBLIC_AUTH_PROVIDERS ?? '')
  .split(',')
  .map((x: string) => x.trim())
  .filter((x: string): x is OAuthProvider => x === 'apple' || x === 'google');

interface AuthState {
  ready: boolean;
  user: AuthUser | null;
  profile: Profile | null;
  init: () => Promise<void>;
  /** `remember`: keep the session on this device (default) or only until the browser/app is closed. */
  signInEmail: (email: string, password: string, remember?: boolean) => Promise<void>;
  /** Returns true when the address must be confirmed before signing in. */
  signUpEmail: (email: string, password: string, displayName: string, remember?: boolean) => Promise<boolean>;
  resendConfirmation: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  /** Used from the reset link (no current password) and from settings (with it). */
  updatePassword: (newPassword: string, currentPassword?: string) => Promise<void>;
  updateEmail: (email: string) => Promise<void>;
  loadProfile: () => Promise<void>;
  updateProfile: (patch: Profile) => Promise<void>;
  usernameAvailable: (username: string) => Promise<boolean>;
  signInApple: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

WebBrowser.maybeCompleteAuthSession();

/** Where email links (confirmation, password reset, email change) should land. */
export function authRedirect(path: '/profile' | '/reset-password'): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin + path;
  return Linking.createURL(path.slice(1));
}

async function exchangeFromUrl(url: string | null | undefined) {
  if (!url) return;
  const code = (() => {
    try {
      return new URL(url).searchParams.get('code');
    } catch {
      return null;
    }
  })();
  if (code) await supabase().auth.exchangeCodeForSession(code).catch(() => {});
}

async function oauth(provider: 'google' | 'apple') {
  const sb = supabase();
  if (Platform.OS === 'web') {
    const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: authRedirect('/profile') } });
    if (error) throw error;
    return;
  }
  const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: authRedirect('/profile'), skipBrowserRedirect: true } });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, authRedirect('/profile'));
  if (result.type === 'success') await exchangeFromUrl(result.url);
}

type RawUser = { id: string; email?: string; new_email?: string; created_at?: string; app_metadata?: { providers?: string[]; provider?: string } };
const toUser = (u: RawUser | undefined | null): AuthUser | null =>
  u
    ? {
        id: u.id,
        email: u.email ?? undefined,
        newEmail: u.new_email ?? undefined,
        createdAt: u.created_at,
        providers: u.app_metadata?.providers ?? (u.app_metadata?.provider ? [u.app_metadata.provider] : ['email']),
      }
    : null;

/** True when the account can sign in with email + password (i.e. is not social-only). */
export const hasPasswordLogin = (u: AuthUser | null) => !!u && u.providers.includes('email');

export const useAuth = create<AuthState>()((set, get) => ({
  ready: !hasBackend,
  user: null,
  profile: null,

  init: async () => {
    if (!hasBackend) return;
    const sb = supabase();
    sb.auth.onAuthStateChange((_event, session) => {
      const user = toUser(session?.user);
      const changed = user?.id !== get().user?.id;
      // Bind the on-device library to this account before anything (sync) looks at it.
      if (user && changed) void claimLibrary(user.id);
      set({ user, ...(changed ? { profile: null } : {}) });
      if (user && changed) void get().loadProfile();
    });
    // Email links (PKCE) arrive as ?code=… on web, or as a deep link on native.
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const url = window.location.href;
      if (new URL(url).searchParams.get('code')) {
        await exchangeFromUrl(url);
        window.history.replaceState({}, '', window.location.pathname);
      }
    } else {
      await exchangeFromUrl(await Linking.getInitialURL());
      Linking.addEventListener('url', ({ url }) => void exchangeFromUrl(url));
    }
    const { data } = await sb.auth.getSession();
    if (data.session?.user && data.session.user.id !== get().user?.id) void claimLibrary(data.session.user.id);
    set({ ready: true, user: toUser(data.session?.user) });
    if (data.session) void get().loadProfile();
  },

  signInEmail: async (email, password, remember = true) => {
    setNextSignInRemember(remember);
    try {
      const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    } finally {
      setNextSignInRemember(null);
    }
    track('sign_in', { method: 'email' });
  },

  signUpEmail: async (email, password, displayName, remember = true) => {
    setNextSignInRemember(remember);
    let data;
    try {
      const res = await supabase().auth.signUp({
        email: email.trim(),
        password,
        options: { data: { display_name: displayName.trim() }, emailRedirectTo: authRedirect('/profile') },
      });
      if (res.error) throw res.error;
      data = res.data;
    } finally {
      setNextSignInRemember(null);
    }
    // With "confirm email" on, Supabase returns no session (and, for an existing address, a user without identities).
    return !data.session;
  },

  resendConfirmation: async (email) => {
    const { error } = await supabase().auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: authRedirect('/profile') } });
    if (error) throw error;
  },

  requestPasswordReset: async (email) => {
    const { error } = await supabase().auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirect('/reset-password') });
    if (error) throw error;
  },

  updatePassword: async (newPassword, currentPassword) => {
    const sb = supabase();
    const email = get().user?.email;
    if (currentPassword !== undefined) {
      if (!email) throw new Error('Not signed in');
      // Re-authenticate before a password change from settings.
      const { error } = await sb.auth.signInWithPassword({ email, password: currentPassword });
      if (error) throw error;
    }
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },

  updateEmail: async (email) => {
    const { data, error } = await supabase().auth.updateUser({ email: email.trim() }, { emailRedirectTo: authRedirect('/profile') });
    if (error) throw error;
    set({ user: toUser(data.user) });
  },

  loadProfile: async () => {
    const uid = get().user?.id;
    if (!uid) return;
    const { data } = await supabase().from('profiles').select('display_name,username,bio,created_at').eq('id', uid).maybeSingle();
    if (data && get().user?.id === uid) {
      set({ profile: { displayName: data.display_name ?? undefined, username: data.username ?? undefined, bio: data.bio ?? undefined, createdAt: data.created_at } });
    }
  },

  updateProfile: async (patch) => {
    const uid = get().user?.id;
    if (!uid) throw new Error('Not signed in');
    const row = {
      display_name: patch.displayName?.trim() || null,
      username: patch.username ? normalizeUsername(patch.username) : null,
      bio: patch.bio?.trim() || null,
    };
    const { error } = await supabase().from('profiles').update(row).eq('id', uid);
    if (error) throw error;
    set({ profile: { ...get().profile, displayName: row.display_name ?? undefined, username: row.username ?? undefined, bio: row.bio ?? undefined } });
  },

  usernameAvailable: async (username) => {
    const { data, error } = await supabase().rpc('username_available', { candidate: normalizeUsername(username) });
    if (error) throw error;
    return !!data;
  },

  signInApple: async () => {
    if (Platform.OS === 'ios') {
      const rawNonce = Crypto.randomUUID();
      const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
      const cred = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL], nonce: hashed });
      if (!cred.identityToken) throw new Error('Apple did not return an identity token.');
      const { error } = await supabase().auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken, nonce: rawNonce });
      if (error) throw error;
    } else {
      await oauth('apple');
    }
    track('sign_in', { method: 'apple' });
  },

  signInGoogle: async () => {
    await oauth('google');
    track('sign_in', { method: 'google' });
  },

  signOut: async () => {
    await supabase().auth.signOut();
    set({ user: null, profile: null });
  },

  /** GDPR right to erasure: the Edge Function deletes the auth user; data cascades. */
  deleteAccount: async () => {
    await callFunction('delete-account', {});
    await supabase().auth.signOut().catch(() => {});
    set({ user: null, profile: null });
  },
}));
