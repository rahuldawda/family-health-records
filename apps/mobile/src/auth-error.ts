// Turns what Supabase Auth returned for an ID-token sign-in into what core's signInWithGoogle expects (STORY-085 AC4): a thrown error means "offline",
// a returned { ok: false } means "the server said no" (generic failure, or the invite-only marker in the message).
// auth-js raises AuthRetryableFetchError both when the request never got an answer (status 0) and for an HTTP 500 to 530 from the server, so the type alone
// does not say "no network": only status 0 (or none) does. A server error must not be shown as "You need internet to sign in".
import type { AuthResult } from '@fhr/core';

export interface AuthJsError { name?: string; message: string; status?: number }

/** Returns the result for a server answer; throws a TypeError (read as offline) only for a real network failure. */
export function authResultFromError(error: AuthJsError | null): AuthResult {
  if (!error) return { ok: true };
  if (error.name === 'AuthRetryableFetchError' && (error.status === undefined || error.status === 0)) throw new TypeError('fetch failed');
  return { ok: false, error: { message: error.message, status: error.status } };
}
