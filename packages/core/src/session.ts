// Session manager (STORY-085 AC4, AC6; ADR-006 item 6; THREAT_MODEL S6, D11). Pure: store, refresh, revoke, clock and cache wipe are
// injected. Refresh tokens are single use, so concurrent callers share one refresh. A refusal by the server wipes the cache and the
// stored session once; a network failure changes nothing. Tokens never reach the logger.
export interface Session { accessToken: string; refreshToken: string; /** epoch seconds */ expiresAt: number }
export type RefreshResult = { ok: true; session: Session } | { ok: false; reason: 'invalid' | 'network' };
export interface SessionStore {
  load(): Promise<Session | null>;
  save(s: Session): Promise<void>;
  clear(): Promise<void>;
}
export interface SessionManagerOptions {
  store: SessionStore;
  refresh(refreshToken: string): Promise<RefreshResult>;
  revoke(refreshToken: string): Promise<void>;
  /** Ends a session that a refresh delivered only after this device had signed out: nothing else holds it (security SO-2). */
  revokeLate?(s: Session): Promise<void>;
  /** milliseconds */
  now(): number;
  wipeCache(): Promise<void>;
  /** Event names only, never values. */
  log?(event: string): void;
}
export type SessionState = 'signed_in' | 'needs_sign_in' | 'signed_out';

/** How long sign-out waits for the server (an expired token is refreshed first) before it wipes the device anyway. */
export const SIGN_OUT_WAIT_MS = 10_000;

export function createSessionManager(o: SessionManagerOptions) {
  let state: SessionState | 'unknown' = 'unknown';
  let inflight: Promise<string | null> | null = null;
  let signOuts = 0;
  const log = (e: string) => { try { o.log?.(e); } catch { /* logging must never break sign-in */ } };

  async function resolve(): Promise<string | null> {
    if (state === 'needs_sign_in' || state === 'signed_out') return null;
    const s = await o.store.load();
    if (!s) { state = 'signed_out'; return null; }
    if (state === 'unknown') state = 'signed_in';
    if (s.expiresAt * 1000 > o.now()) return s.accessToken;
    log('session.refresh');
    const began = signOuts;
    let r: RefreshResult;
    try { r = await o.refresh(s.refreshToken); } catch { r = { ok: false, reason: 'network' }; }
    // The answer may come late, after sign-out stopped waiting for it, or after another tab signed out or in. It then stores and wipes nothing.
    const held = await o.store.load().catch(() => null);
    if (signOuts !== began) {
      if (r.ok) void o.revokeLate?.(r.session).catch(() => log('session.revoke_failed'));
      return null;
    }
    // another tab got the same answer first
    if (held && r.ok && held.refreshToken === r.session.refreshToken) return held.accessToken;
    if (held?.refreshToken !== s.refreshToken) return null;
    if (r.ok) {
      await o.store.save(r.session);
      state = 'signed_in';
      return r.session.accessToken;
    }
    if (r.reason === 'invalid') {
      state = 'needs_sign_in';
      log('session.refused');
      await o.wipeCache();
      await o.store.clear();
      return null;
    }
    log('session.offline');
    return null;
  }

  return {
    getAccessToken(): Promise<string | null> {
      if (inflight) return inflight;
      const run: Promise<string | null> = resolve().finally(() => { if (inflight === run) inflight = null; });
      inflight = run;
      return run;
    },
    state(): SessionState { return state === 'unknown' ? 'signed_in' : state; },
    /** Call after a successful sign-in so the manager reads the new session. */
    async adopt(s: Session): Promise<void> { await o.store.save(s); state = 'signed_in'; inflight = null; },
    async signOut(): Promise<void> {
      const s = await o.store.load().catch(() => null);
      if (s) {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const revoked = (async () => { try { await o.revoke(s.refreshToken); } catch { log('session.revoke_failed'); } })();
        await Promise.race([revoked, new Promise<void>((done) => { timer = setTimeout(done, SIGN_OUT_WAIT_MS); })]);
        clearTimeout(timer);
      }
      // from here an answer still on its way is dropped
      signOuts += 1;
      inflight = null;
      await o.wipeCache();
      await o.store.clear();
      state = 'signed_out';
      log('session.signed_out');
    },
  };
}
export type SessionManager = ReturnType<typeof createSessionManager>;
