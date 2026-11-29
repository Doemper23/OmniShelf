import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

/**
 * Supabase configuration. Both values are public (the publishable key only allows
 * what Row Level Security permits). When they are missing, the app runs fully
 * local: no accounts, no sync, and keyed catalogues (TMDB, IGDB) fall back to
 * keyless ones.
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';
export const hasBackend = !!(SUPABASE_URL && SUPABASE_KEY);

const isSSR = Platform.OS === 'web' && typeof window === 'undefined';

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (!hasBackend) throw new Error('Supabase is not configured');
  client ??= createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      storage: isSSR ? undefined : AsyncStorage,
      autoRefreshToken: true,
      persistSession: !isSSR,
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
  return client;
}

/** Calls an Edge Function with the user's session when signed in. */
export async function callFunction<T>(name: string, body: unknown, signal?: AbortSignal): Promise<T> {
  if (!hasBackend) throw new Error('Supabase is not configured');
  const { data } = await supabase().auth.getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_KEY,
      ...(data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}),
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return (await res.json()) as T;
}
