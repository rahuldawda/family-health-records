// The one place a request to our own API gets its time limit (STORY-051). React Native's Android client sets no timeout at all, and a browser ends a dead request late, so without a limit a screen
// that waits for an answer can wait for ever. Every read is limited by default: a new one needs nothing here. A write is never limited here, because after a timeout the change may already be saved
// and "it did not work" would then be false. Signed file links (uploads and downloads) are not our API and pass through untouched: a large file needs a limit on progress, not on total time.
// Every api in core takes its fetch from `apiFetch`; test STORY-051.read-limit fails when one does not.

/** How long a read may go unanswered, headers and body together. */
export const READ_TIMEOUT_MS = 10_000;

/** The Edge Functions and database functions that change something. Everything else called by POST is a read; a table insert or update is a write by its method and path. */
export const WRITE_ENDPOINTS: ReadonlySet<string> = new Set([
  'save-about-you', 'create-upload', 'complete-upload', 'change-role', 'transfer-ownership', 'create-invite', 'create-profile', 'approve-child-profile', 'decline-child-profile',
  'request-leave', 'cancel-leave', 'decide-leave', 'remove-member', 'withdraw-consent', 'undo-consent-withdrawal', 'request-account-deletion', 'prepare-invite', 'redeem-invite',
  'set_my_ui_mode', 'set_my_person_choice', 'set_my_reports_everyone', 'clear_my_unavailable_choices', 'record_export', 'cancel_my_deletion', 'record_my_consent_again', 'record_my_disclaimer_ack',
]);

const API_PATH = /\/(rest|functions|auth)\/v1\/([^?#]*)/;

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

/** A read that ran out of time rejects like a network failure, which every caller already reads as "offline". */
const timedOut = () => new TypeError('timed out');

/** `fetch` for an api of ours. A read is aborted and rejected after `timeoutMs`; its body is read inside the limit, so a body that stops half-way ends the same way. */
export function apiFetch(o: { fetchFn?: typeof fetch; readTimeoutMs?: number }): typeof fetch {
  const inner = o.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const limit = o.readTimeoutMs ?? READ_TIMEOUT_MS;
  return ((input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    if (!isApiRead(String(input), init?.method)) return inner(input, init);
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => { stop.abort(); reject(timedOut()); }, limit); });
    const answer = (async () => {
      const res = await inner(input, { ...init, signal: stop.signal });
      let body: unknown; let unreadable: unknown; let readable = true;
      try { body = await res.json(); } catch (e) { readable = false; unreadable = e; }
      // the caller treats an empty or non-JSON body as before: its own `json()` rejects
      return { ok: res.ok, status: res.status, headers: res.headers, json: async () => { if (!readable) throw unreadable; return body; } } as Response;
    })();
    return Promise.race([answer, late]).finally(() => clearTimeout(timer));
  }) as typeof fetch;
}
