import * as SecureStore from 'expo-secure-store';

/** Reads without ever throwing: an entry the phone can no longer decrypt is
 *  dropped, or the app would crash at every start. */
export function readSaved(key: string): string | null {
  try {
    return SecureStore.getItem(key);
  } catch {
    void SecureStore.deleteItemAsync(key).catch(() => {});
    return null;
  }
}
