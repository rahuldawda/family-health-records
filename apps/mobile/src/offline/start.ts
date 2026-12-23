// STORY-051 AC2 (docs/security/STORY-051-offline-start.md): what the app opens when the server cannot be asked. Pure, over ports. A session stored on the phone that the server has not refused (the auth library deletes a
// refused one) opens the saved copy of its account and nothing else; a session is "signed in" only when the auth library hands one out.
import type { GateAnswer } from '@fhr/core';
import { mayEnterOffline } from './cold-start.ts';
import type { OpenState } from './emergency-store.ts';

/** The auth library refreshes a token this long before it expires (auth-js 2.120.1, EXPIRY_MARGIN_MS). */
export const REFRESH_MARGIN_MS = 90_000;
/** No read at app start waits longer than this. */
export const START_LIMIT_MS = 5000;
/** The phone's own "is a network up" answers at once when it answers at all. */
export const ONLINE_LIMIT_MS = 2000;

export interface StoredSession { accountId: string; expiresAt: number }

/** The session as the auth library stored it, or null when there is none or it cannot be used (no refresh token, no account id). */
export function parseStoredSession(raw: string | null, accountIdOf: (accessToken: string) => string | null): StoredSession | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { access_token?: unknown; refresh_token?: unknown; expires_at?: unknown } | null;
    if (!v || typeof v.access_token !== 'string' || typeof v.refresh_token !== 'string' || !v.refresh_token || typeof v.expires_at !== 'number') return null;
    const accountId = accountIdOf(v.access_token);
    return accountId ? { accountId, expiresAt: v.expires_at } : null;
  } catch { return null; }
}

/** `wipe`: the storage was read and holds no session, so no copy may stay (STORY-080). Never set when the storage could not be read. */
export type Start = { mode: 'signed_in' } | { mode: 'saved_copy'; accountId: string } | { mode: 'signed_out'; wipe: boolean };

/** The value, or undefined when it failed or did not come within the limit. */
async function within<T>(run: () => Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([run(), new Promise<undefined>((r) => { timer = setTimeout(() => r(undefined), ms); })]);
  } catch { return undefined; } finally { clearTimeout(timer); }
}

/** The phone's connection, or undefined when the check did not answer within the limit: that counts as no answer. */
export const askPhone = (phoneOnline: () => Promise<boolean>): Promise<boolean | undefined> => within(phoneOnline, ONLINE_LIMIT_MS);

export async function decideStart(p: { readStored(): Promise<StoredSession | null>; liveSession(): Promise<boolean>; phoneOnline(): Promise<boolean>; now(): number }): Promise<Start> {
  const before = await within(() => p.readStored(), START_LIMIT_MS);
  // no network and a token that needs a refresh: there is nothing to wait for
  if (before && before.expiresAt * 1000 - p.now() < REFRESH_MARGIN_MS && (await askPhone(() => p.phoneOnline())) !== true) return { mode: 'saved_copy', accountId: before.accountId };
  if (await within(() => p.liveSession(), START_LIMIT_MS)) return { mode: 'signed_in' };
  // read again: a refresh the server refused has deleted the session by now
  const after = await within(() => p.readStored(), START_LIMIT_MS);
  if (after) return { mode: 'saved_copy', accountId: after.accountId };
  return { mode: 'signed_out', wipe: after === null };
}

export type Refreshed = 'refreshed' | 'refused' | 'no_answer';
/** A forced refresh waits no longer than this; the auth library retries a failed one for longer by itself. */
export const REFRESH_LIMIT_MS = 15_000;

/** One forced refresh. 'refused' only for an error the auth library does not retry: `keepSessionUnlessRefused` lets only a real refusal of the session reach it as such. */
export async function forceRefresh(refresh: () => Promise<{ data: { session: unknown }; error: { name: string } | null }>): Promise<Refreshed> {
  const r = await within(refresh, REFRESH_LIMIT_MS);
  if (r?.data.session) return 'refreshed';
  const name = r?.error?.name;
  return name && name !== 'AuthRetryableFetchError' && name !== 'AuthRefreshDiscardedError' ? 'refused' : 'no_answer';
}

/** A gate read, where a 401 is a question and not an answer: refresh once and read again. `read` takes the current access token each time. */
export async function askGate<T extends { answer: GateAnswer }>(read: () => Promise<T>, refresh: () => Promise<Refreshed>): Promise<T> {
  const first = await read();
  if (first.answer !== 'unauthorized') return first;
  const r = await refresh();
  if (r !== 'refreshed') return { ...first, answer: r };
  const again = await read();
  // still 401 just after the sign-in server renewed the session: not a refusal of this person (the rule, docs/security/STORY-051-offline-start.md)
  return again.answer === 'unauthorized' ? { ...again, answer: 'no_answer' } : again;
}

/** One gate read that did not pass: open the saved copy, treat the session as refused (wipe, open nothing), or keep "Try again". */
export function gateOutcome(i: { answer: GateAnswer; phoneOnline: boolean; savedCopy: OpenState | null }): 'saved_copy' | 'refused' | 'retry' {
  if (i.answer === 'refused') return 'refused';
  return mayEnterOffline({ phoneOnline: i.phoneOnline, savedCopy: i.savedCopy, noAnswer: i.answer === 'no_answer' }) ? 'saved_copy' : 'retry';
}

/** A sign-out while only the saved copy is open: the server cannot be asked, so the stored session is deleted and the sign-in screen drawn without waiting for the auth library's own sign-out. */
export async function leaveSavedCopy(p: { savedCopyOnly: boolean; removeStored(): Promise<void>; showSignIn(): void }): Promise<void> {
  if (!p.savedCopyOnly) return;
  try { await p.removeStored(); } catch { /* the library's sign-out, which follows, removes it too */ }
  p.showSignIn();
}
