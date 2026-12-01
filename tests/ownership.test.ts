import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it } from 'vitest';
import { claimLibrary } from '@/lib/ownership';
import { resetSyncCursors } from '@/lib/syncCursor';
import { reducers, useShelf } from '@/store/shelf';

const seed = () => {
  const { items } = reducers.add({ items: {} }, { key: 'k:1', provider: 'k', externalId: '1', category: 'book', title: 'Dune' }, 'queue');
  useShelf.setState({ items, collections: {} });
};

describe('library ownership', () => {
  beforeEach(() => {
    useShelf.setState({ items: {}, collections: {}, ownerId: undefined });
  });

  it('adopts a library built without an account', async () => {
    seed();
    await claimLibrary('user-a');
    expect(Object.keys(useShelf.getState().items)).toHaveLength(1);
    expect(useShelf.getState().ownerId).toBe('user-a');
  });

  it('keeps the library when the same account signs in again', async () => {
    seed();
    useShelf.setState({ ownerId: 'user-a' });
    await claimLibrary('user-a');
    expect(Object.keys(useShelf.getState().items)).toHaveLength(1);
  });

  it("never merges another account's local library", async () => {
    seed();
    useShelf.setState({ ownerId: 'user-a' });
    await AsyncStorage.setItem('omnishelf-sync-user-b', '{"pulledAt":"2026-01-01","pushedAt":1}');
    await claimLibrary('user-b');
    expect(useShelf.getState().items).toEqual({});
    expect(useShelf.getState().ownerId).toBe('user-b');
    // sync cursors are reset too, so user-b's cloud library is pulled in full
    expect(await AsyncStorage.getItem('omnishelf-sync-user-b')).toBeNull();
  });

  it('resetSyncCursors only removes sync cursors', async () => {
    await AsyncStorage.setItem('omnishelf-sync-x', '1');
    await AsyncStorage.setItem('other-key', '1');
    await resetSyncCursors();
    expect(await AsyncStorage.getItem('omnishelf-sync-x')).toBeNull();
    expect(await AsyncStorage.getItem('other-key')).toBe('1');
  });
});
