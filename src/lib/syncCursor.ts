import AsyncStorage from '@react-native-async-storage/async-storage';

const CURSOR_PREFIX = 'omnishelf-sync-';
export const cursorKey = (uid: string) => CURSOR_PREFIX + uid;

/** Forget what has been synced, e.g. after the local library was cleared. */
export async function resetSyncCursors() {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CURSOR_PREFIX));
  if (keys.length) await AsyncStorage.multiRemove(keys);
}
