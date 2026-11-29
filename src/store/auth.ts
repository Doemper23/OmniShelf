import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { track } from '@/lib/analytics';
import { callFunction, hasBackend, supabase } from '@/lib/backend';

export interface AuthUser {
  id: string;
  email?: string;
}

interface AuthState {
  ready: boolean;
  user: AuthUser | null;
  init: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  /** Returns true when the project requires email confirmation first. */
  signUpEmail: (email: string, password: string) => Promise<boolean>;
  signInApple: () => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

WebBrowser.maybeCompleteAuthSession();

const redirectTo = () => (Platform.OS === 'web' ? window.location.origin + '/profile' : Linking.createURL('auth-callback'));

async function oauth(provider: 'google' | 'apple') {
  const sb = supabase();
  if (Platform.OS === 'web') {
    const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: redirectTo() } });
    if (error) throw error;
    return; // page navigates away; the code is exchanged in init()
  }
  const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: redirectTo(), skipBrowserRedirect: true } });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo());
  if (result.type !== 'success') return;
  const code = new URL(result.url).searchParams.get('code');
  if (!code) throw new Error('Sign-in was not completed.');
  const { error: exErr } = await sb.auth.exchangeCodeForSession(code);
  if (exErr) throw exErr;
}

export const useAuth = create<AuthState>()((set) => ({
  ready: !hasBackend,
  user: null,

  init: async () => {
    if (!hasBackend) return;
    const sb = supabase();
    // Web OAuth redirect lands here with ?code=… (PKCE).
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const code = new URL(window.location.href).searchParams.get('code');
      if (code) {
        await sb.auth.exchangeCodeForSession(code).catch(() => {});
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
    const { data } = await sb.auth.getSession();
    const u = data.session?.user;
    set({ ready: true, user: u ? { id: u.id, email: u.email ?? undefined } : null });
    sb.auth.onAuthStateChange((_event, session) => {
      const su = session?.user;
      set({ user: su ? { id: su.id, email: su.email ?? undefined } : null });
    });
  },

  signInEmail: async (email, password) => {
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    if (error) throw error;
    track('sign_in', { method: 'email' });
  },

  signUpEmail: async (email, password) => {
    const { data, error } = await supabase().auth.signUp({ email, password });
    if (error) throw error;
    return !data.session;
  },

  signInApple: async () => {
    if (Platform.OS === 'ios') {
      // Native Sign in with Apple; Supabase verifies the identity token against the raw nonce.
      const rawNonce = Crypto.randomUUID();
      const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: hashed,
      });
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
  },

  /** GDPR right to erasure: the Edge Function deletes the auth user; data cascades. */
  deleteAccount: async () => {
    await callFunction('delete-account', {});
    await supabase().auth.signOut().catch(() => {});
    set({ user: null });
  },
}));
