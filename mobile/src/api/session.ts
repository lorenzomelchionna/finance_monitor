import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

/** The server has one user and checks name and password on every request
 *  (HTTP Basic). They are kept in the phone's keystore, never elsewhere. */
export interface Credentials {
  username: string;
  password: string;
}

const KEY = 'credentials';

function read(): Credentials | null {
  try {
    const saved = SecureStore.getItem(KEY);
    return saved ? (JSON.parse(saved) as Credentials) : null;
  } catch {
    // Unreadable, as after a restore on another phone: sign in again.
    void SecureStore.deleteItemAsync(KEY).catch(() => {});
    return null;
  }
}

let current = read();
let expired = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export const credentials = () => current;
/** Signed out by the server and not by hand: the password has changed. */
export const wasRefused = () => expired;

export function saveCredentials(c: Credentials) {
  SecureStore.setItem(KEY, JSON.stringify(c));
  current = c;
  expired = false;
  notify();
}

export function forgetCredentials({ refused = false } = {}) {
  if (!current) return;
  current = null;
  expired = refused;
  void SecureStore.deleteItemAsync(KEY).catch(() => {});
  notify();
}

export function useSignedIn(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current !== null,
  );
}
