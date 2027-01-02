// The one place a request to our own API gets its time limit (STORY-051). React Native's Android client sets no timeout at all, and a browser ends a dead request late, so without a limit a screen
// that waits for an answer can wait for ever. Every read is limited by default: a new one needs nothing here. A write is limited only when listed in WRITE_LIMITS, because after a timeout the change
// may already be saved and "it did not work" would then be false. Signed file links (uploads and downloads) are not our API and pass through untouched: a large file needs a limit on progress, not on total time.
// Every api in core takes its fetch from `apiFetch`; test STORY-051.read-limit fails when one does not.

/** How long a read may go unanswered, headers and body together. */
export const READ_TIMEOUT_MS = 10_000;

/** The Edge Functions and database functions that change something. Everything else called by POST is a read; a table insert or update is a write by its method and path. */
export const WRITE_ENDPOINTS: ReadonlySet<string> = new Set([
  'abandon_upload', 'save-about-you', 'create-upload', 'complete-upload', 'change-role', 'transfer-ownership', 'create-invite', 'create-profile', 'approve-child-profile', 'decline-child-profile',
  'request-leave', 'cancel-leave', 'decide-leave', 'remove-member', 'withdraw-consent', 'undo-consent-withdrawal', 'request-account-deletion', 'prepare-invite', 'redeem-invite',
  'set_my_ui_mode', 'set_my_person_choice', 'set_my_reports_everyone', 'clear_my_unavailable_choices', 'record_export', 'record_export_saved', 'cancel_my_deletion', 'record_my_consent_again', 'record_my_disclaimer_ack',
  'correct_reading', 'save_own_test', 'answer_readings', 'add_reading',
]);

/** `complete-upload` hashes the whole stored file before it answers; asking again with the same id is safe. */
export const COMPLETE_TIMEOUT_MS = 60_000;
/** One attempt at a token refresh. The server stops a request after 10 s by default, and giving up is safe: the same token sent again gets the same answer (security review, 23 Dec 2026). */
export const REFRESH_TIMEOUT_MS = 15_000;
const REFRESH_PATH = '/auth/v1/token?';
/** Split, not matched with one pattern: a pattern over the whole address gets slow on a long one (CodeQL js/polynomial-redos). */
const isRefresh = (url: string, method: string | undefined): boolean => {
  const at = method?.toUpperCase() === 'POST' ? url.indexOf(REFRESH_PATH) : -1;
  return at >= 0 && (url.slice(at + REFRESH_PATH.length).split('#', 1)[0] ?? '').split('&').includes('grant_type=refresh_token');
};

/** A write whose screen reads the state again afterwards (write-outcome.ts). Longer than a read: giving up on a write that is still running would show the old state. */
export const WRITE_TIMEOUT_MS = 30_000;
const READ_BACK = ['change-role', 'transfer-ownership', 'create-invite', 'create-profile', 'approve-child-profile', 'decline-child-profile', 'request-leave', 'cancel-leave', 'decide-leave', 'remove-member', 'withdraw-consent', 'undo-consent-withdrawal', 'request-account-deletion', 'save-about-you'];
/** Page text is the one large body of a write. */
export const PAGES_TIMEOUT_MS = 60_000;

/**
 * The POSTs that change something and still get a limit: what the screen says when they fail stays true if the change was in fact saved. Add one only when that holds.
 * `record_export`: "Nothing was saved" (no file is made). `record_export_saved` fails silently: the file is there, and "Last export" keeps the earlier date. The look, the unavailable choices and sign-out's revoke fail silently (sign-out
 * goes on and wipes the device). `create-upload` and the page text: "Nothing was added" (no report is finished; an
 * unfinished one is removed by the nightly job). A screen that reads the state again after no answer says nothing false either. Each keeps the read limit unless it says otherwise.
 */
const WRITE_LIMITS: ReadonlyMap<string, number | null> = new Map([
  ['functions/create-upload', null], ['rest/document_pages', PAGES_TIMEOUT_MS], ['rest/rpc/record_export', null], ['rest/rpc/record_export_saved', null], ['rest/rpc/set_my_ui_mode', null], ['rest/rpc/clear_my_unavailable_choices', null],
  ['auth/logout', null],
  ['rest/rpc/cancel_my_deletion', WRITE_TIMEOUT_MS], ['rest/rpc/record_my_consent_again', WRITE_TIMEOUT_MS],
  ['rest/rpc/abandon_upload', WRITE_TIMEOUT_MS], ['rest/rpc/set_my_person_choice', WRITE_TIMEOUT_MS], ['rest/rpc/correct_reading', WRITE_TIMEOUT_MS], ['rest/rpc/save_own_test', WRITE_TIMEOUT_MS], ['rest/rpc/answer_readings', WRITE_TIMEOUT_MS], ['rest/rpc/add_reading', WRITE_TIMEOUT_MS], ['rest/rpc/set_my_reports_everyone', WRITE_TIMEOUT_MS], ['rest/emergency_cards', WRITE_TIMEOUT_MS],
  ['functions/complete-upload', COMPLETE_TIMEOUT_MS],
  ...READ_BACK.map((name): [string, number] => [`functions/${name}`, WRITE_TIMEOUT_MS]),
]);

const API_PATH = /\/(rest|functions|auth)\/v1\/([^?#]*)/;

/** How long this request may go unanswered, or undefined for no limit. */
function limitOf(url: string, method: string | undefined, readMs: number): number | undefined {
  if (isApiRead(url, method)) return readMs;
  if (isRefresh(url, method)) return REFRESH_TIMEOUT_MS;
  const m = API_PATH.exec(url);
  // the emergency card is inserted, and updated by PATCH when there is one already
  const verb = method?.toUpperCase();
  const own = m && (verb === 'POST' || (verb === 'PATCH' && m[2] === 'emergency_cards')) ? WRITE_LIMITS.get(`${m[1]}/${m[2]}`) : undefined;
  return own === undefined ? undefined : own ?? readMs;
}

export function isApiRead(url: string, method = 'GET'): boolean {
  const m = API_PATH.exec(url);
  if (!m) return false;
  const verb = method.toUpperCase();
  if (verb === 'GET' || verb === 'HEAD') return true;
  if (verb !== 'POST' || m[1] === 'auth') return false;
  const path = m[2]!;
  if (m[1] === 'functions') return !WRITE_ENDPOINTS.has(path);
  return path.startsWith('rpc/') && !WRITE_ENDPOINTS.has(path.slice(4));
}

/** A request that ran out of time rejects like a network failure, which every caller already reads as "offline". */
const timedOut = () => new TypeError('timed out');

/** `fetch` for an api of ours. A limited request is aborted and rejected at its limit; its body is read inside the limit, so a body that stops half-way ends the same way. */
export function apiFetch(o: { fetchFn?: typeof fetch; readTimeoutMs?: number }): typeof fetch {
  const inner = o.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const readMs = o.readTimeoutMs ?? READ_TIMEOUT_MS;
  return ((input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const limit = limitOf(String(input), init?.method, readMs);
    if (limit === undefined) return inner(input, init);
    const stop = new AbortController();
    // the caller's own abort still works (no AbortSignal.any on every phone)
    const theirs = init?.signal;
    const passOn = () => stop.abort();
    if (theirs?.aborted) passOn(); else theirs?.addEventListener('abort', passOn);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => { stop.abort(); reject(timedOut()); }, limit); });
    const answer = (async () => {
      const res = await inner(input, { ...init, signal: stop.signal });
      let body: unknown; let unreadable: unknown; let readable = true;
      try { body = await res.json(); } catch (e) { readable = false; unreadable = e; }
      // the caller treats an empty or non-JSON body as before: its own `json()` rejects
      return { ok: res.ok, status: res.status, headers: res.headers, json: async () => { if (!readable) throw unreadable; return body; } } as Response;
    })();
    return Promise.race([answer, late]).finally(() => { clearTimeout(timer); theirs?.removeEventListener('abort', passOn); });
  }) as typeof fetch;
}

/** For a client that makes its own requests (the phone's auth library): the limits on the token refresh and on logout, and nothing else is touched. A logout that answered late could sign out
 *  somebody who has signed in again since (security SO-1). */
export function limitRefresh(fetchFn?: typeof fetch): typeof fetch {
  const inner = fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const limited = apiFetch({ fetchFn: inner });
  return ((input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const url = String(input);
    const ours = isRefresh(url, init?.method) || (init?.method?.toUpperCase() === 'POST' && /\/auth\/v1\/logout(?:[?#]|$)/.test(url));
    return ours ? limited(input, init) : inner(input, init);
  }) as typeof fetch;
}
