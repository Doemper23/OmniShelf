import { useShelf } from '@/store/shelf';
import { resetSyncCursors } from './syncCursor';

/**
 * The on-device library belongs to one account at a time. Signing in as someone else on
 * the same device clears the previous account's local copy first (it lives in their cloud
 * account), so libraries are never merged across people. A library that was built without
 * an account is adopted by the first account that signs in.
 */
export async function whenShelfHydrated() {
  if (useShelf.persist.hasHydrated()) return;
  await new Promise<void>((resolve) => {
    const off = useShelf.persist.onFinishHydration(() => {
      off();
      resolve();
    });
  });
}

const claims = new Map<string, Promise<void>>();

export function claimLibrary(userId: string): Promise<void> {
  const claim = (async () => {
    await whenShelfHydrated();
    const shelf = useShelf.getState();
    if (shelf.ownerId && shelf.ownerId !== userId) {
      shelf.clearAll();
      await resetSyncCursors();
    }
    useShelf.getState().setOwner(userId);
  })();
  claims.set(userId, claim);
  return claim;
}

/** Sync waits for this, so it never pushes another account's local data. */
export const libraryReady = (userId: string) => claims.get(userId) ?? Promise.resolve();
