import { extractErrorMessage } from '@shared/apiError';

import { credentials, forgetCredentials, type Credentials } from './session';

export const SERVER = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');

/** Generous on purpose: Railway puts the server to sleep, and the first
 *  history request also waits for the price provider. */
const TIMEOUT_MS = 90_000;

const OFFLINE = 'Il server non risponde. Controlla la connessione e riprova.';

/** What the proxy answers while the server is still getting up. */
const WAKING = [502, 503, 504];
const WAKE_TRIES = 4;
const WAKE_PAUSE_MS = 2_500;

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

export const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Qualcosa non ha funzionato. Riprova.';

function basicAuth({ username, password }: Credentials): string {
  // Through UTF-8, as the server decodes it: btoa alone breaks on accents.
  const bytes = new TextEncoder().encode(`${username}:${password}`);
  return `Basic ${btoa(String.fromCharCode(...bytes))}`;
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT';
  json?: unknown;
  form?: FormData;
  /** Try these instead of the saved ones, when signing in. */
  as?: Credentials;
}

export async function call<T>(path: string, { method = 'GET', json, form, as }: Options = {}): Promise<T> {
  const who = as ?? credentials();
  if (!who) throw new ApiError('Accedi per continuare.', 401);

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const send = () =>
      fetch(SERVER + path, {
        method,
        headers: {
          Authorization: basicAuth(who),
          ...(json !== undefined && { 'Content-Type': 'application/json' }),
        },
        body: json !== undefined ? JSON.stringify(json) : form,
        signal: abort.signal,
      }).catch(() => {
        throw new ApiError(OFFLINE);
      });
    let response = await send();
    // Only reads: a write might have gone through before the error.
    for (let i = 1; i < WAKE_TRIES && method === 'GET' && WAKING.includes(response.status); i++) {
      await new Promise((resolve) => setTimeout(resolve, WAKE_PAUSE_MS));
      response = await send();
    }
    if (response.status === 401) {
      // Only if they are still the ones in use, or a late answer would sign
      // out whoever has just come in with the new password.
      if (!as && who === credentials()) forgetCredentials({ refused: true });
      throw new ApiError('Nome o password sbagliati.', 401);
    }
    const body: unknown = await response.json().catch(() => {
      // The connection can still drop after the headers. As an empty success
      // it would leave the page loading forever.
      if (response.ok) throw new ApiError(OFFLINE);
      return null;
    });
    if (!response.ok) {
      throw new ApiError(
        body ? extractErrorMessage(body) : `Il server ha risposto con un errore (${response.status}).`,
        response.status,
      );
    }
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}
