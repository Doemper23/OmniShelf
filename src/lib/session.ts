import { useAuth } from '@/store/auth';
import { useShelf } from '@/store/shelf';
import { syncNow, useSync } from './sync';
import { resetSyncCursors } from './syncCursor';

/**
 * Signs out without losing anything: pushes pending changes first, and only then removes
 * the local copy (it stays in the account and returns on the next sign-in). If the final
 * sync fails, the local copy is kept so nothing is lost.
 */
export async function signOutSafely(): Promise<{ clearedLocal: boolean }> {
  await syncNow();
  const unsynced = useSync.getState().status === 'error';
  await useAuth.getState().signOut();
  if (unsynced) return { clearedLocal: false };
  const shelf = useShelf.getState();
  shelf.clearAll();
  shelf.setOwner(undefined);
  await resetSyncCursors();
  return { clearedLocal: true };
}
