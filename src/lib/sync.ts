import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { create } from 'zustand';
import { useAuth } from '@/store/auth';
import { useShelf } from '@/store/shelf';
import { Collection, ShelfItem } from '@/types';
import { hasBackend, supabase } from './backend';
import { libraryReady } from './ownership';
import { cursorKey } from './syncCursor';

/**
 * Local-first sync. The device store is the source of truth for the UI; the cloud
 * keeps one row per entity (`data` jsonb + a few indexed columns). Conflicts are
 * resolved last-writer-wins on the client `updated_at` (enforced by a DB trigger too).
 *
 * push:  rows changed since the last push + pending deletions (as tombstones)
 * pull:  rows whose server_updated_at > cursor (other devices' changes and tombstones)
 * when:  sign-in, app foreground, local changes (debounced), realtime notifications
 */

interface Row<T> {
  id: string;
  user_id: string;
  data: T | null;
  updated_at: number;
  deleted: boolean;
  server_updated_at: string;
}

interface SyncState {
  status: 'idle' | 'syncing' | 'error' | 'disabled';
  lastSyncedAt?: number;
  error?: string;
}
export const useSync = create<SyncState>(() => ({ status: hasBackend ? 'idle' : 'disabled' }));

interface Cursor {
  pulledAt: string;
  pushedAt: number;
}

async function readCursor(uid: string): Promise<Cursor> {
  try {
    const raw = await AsyncStorage.getItem(cursorKey(uid));
    if (raw) return JSON.parse(raw) as Cursor;
  } catch {}
  return { pulledAt: '1970-01-01T00:00:00Z', pushedAt: 0 };
}
const writeCursor = (uid: string, c: Cursor) => AsyncStorage.setItem(cursorKey(uid), JSON.stringify(c));

async function pullTable<T>(table: string, uid: string, since: string) {
  const rows: Row<T>[] = [];
  let cursor = since;
  // Page through in server order so a large first sync completes.
  for (;;) {
    const { data, error } = await supabase()
      .from(table)
      .select('id,data,updated_at,deleted,server_updated_at')
      .eq('user_id', uid)
      .gt('server_updated_at', cursor)
      .order('server_updated_at', { ascending: true })
      .limit(500);
    if (error) throw error;
    rows.push(...((data ?? []) as Row<T>[]));
    if (!data || data.length < 500) break;
    cursor = data[data.length - 1].server_updated_at;
  }
  return rows;
}

let running: Promise<void> | null = null;

export function syncNow(): Promise<void> {
  if (!hasBackend) return Promise.resolve();
  running ??= doSync().finally(() => {
    running = null;
  });
  return running;
}

async function doSync() {
  const user = useAuth.getState().user;
  if (!user) return;
  useSync.setState({ status: 'syncing', error: undefined });
  try {
    await libraryReady(user.id);
    const sb = supabase();
    const cursor = await readCursor(user.id);
    const startedAt = Date.now();
    const shelf = useShelf.getState();

    // ---- push ----
    const items = Object.values(shelf.items).filter((i) => i.updatedAt > cursor.pushedAt);
    const collections = Object.values(shelf.collections).filter((c) => c.updatedAt > cursor.pushedAt);
    const deletes = shelf.pendingDeletes;
    const itemRows = [
      ...items.map((i) => ({ id: i.id, user_id: user.id, data: i, category: i.category, status: i.status, updated_at: i.updatedAt, deleted: false })),
      ...deletes.filter((d) => d.kind === 'item').map((d) => ({ id: d.id, user_id: user.id, data: null, category: null, status: null, updated_at: d.at, deleted: true })),
    ];
    const collectionRows = [
      ...collections.map((c) => ({ id: c.id, user_id: user.id, data: c, kind: c.kind, updated_at: c.updatedAt, deleted: false })),
      ...deletes.filter((d) => d.kind === 'collection').map((d) => ({ id: d.id, user_id: user.id, data: null, kind: null, updated_at: d.at, deleted: true })),
    ];
    for (let i = 0; i < itemRows.length; i += 500) {
      const { error } = await sb.from('library_items').upsert(itemRows.slice(i, i + 500), { onConflict: 'user_id,id' });
      if (error) throw error;
    }
    if (collectionRows.length) {
      const { error } = await sb.from('collections').upsert(collectionRows, { onConflict: 'user_id,id' });
      if (error) throw error;
    }
    if (deletes.length) shelf.clearPendingDeletes(Math.max(...deletes.map((d) => d.at)));

    // ---- pull ----
    const [ri, rc] = await Promise.all([
      pullTable<ShelfItem>('library_items', user.id, cursor.pulledAt),
      pullTable<Collection>('collections', user.id, cursor.pulledAt),
    ]);
    useShelf.getState().applyRemote(
      ri.filter((r) => !r.deleted && r.data).map((r) => r.data!),
      rc.filter((r) => !r.deleted && r.data).map((r) => r.data!),
      ri.filter((r) => r.deleted).map((r) => r.id),
      rc.filter((r) => r.deleted).map((r) => r.id),
    );
    const latest = [...ri, ...rc].reduce((m, r) => (r.server_updated_at > m ? r.server_updated_at : m), cursor.pulledAt);
    await writeCursor(user.id, { pulledAt: latest, pushedAt: startedAt });
    useSync.setState({ status: 'idle', lastSyncedAt: Date.now() });
  } catch (e) {
    useSync.setState({ status: 'error', error: e instanceof Error ? e.message : String(e) });
  }
}

let channel: RealtimeChannel | null = null;
let debounce: ReturnType<typeof setTimeout> | null = null;
const schedule = (ms = 2500) => {
  if (debounce) clearTimeout(debounce);
  debounce = setTimeout(() => void syncNow(), ms);
};

/** Wires sync to auth state, local changes, app foreground and realtime. Call once at startup. */
export function startSync(): () => void {
  if (!hasBackend) return () => {};
  const subs: (() => void)[] = [];

  const onUser = (uid: string | undefined) => {
    channel?.unsubscribe();
    channel = null;
    if (!uid) return;
    void syncNow();
    channel = supabase()
      .channel(`library-${uid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'library_items', filter: `user_id=eq.${uid}` }, () => schedule(500))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'collections', filter: `user_id=eq.${uid}` }, () => schedule(500))
      .subscribe();
  };
  onUser(useAuth.getState().user?.id);
  subs.push(useAuth.subscribe((s, prev) => s.user?.id !== prev.user?.id && onUser(s.user?.id)));
  subs.push(
    useShelf.subscribe((s, prev) => {
      if (useAuth.getState().user && (s.items !== prev.items || s.collections !== prev.collections)) schedule();
    }),
  );
  const app = AppState.addEventListener('change', (st) => st === 'active' && useAuth.getState().user && schedule(0));
  subs.push(() => app.remove());

  return () => {
    subs.forEach((u) => u());
    channel?.unsubscribe();
  };
}
