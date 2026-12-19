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
  /** milliseconds */
  now(): number;
  wipeCache(): Promise<void>;
  /** Event names only, never values. */
  log?(event: string): void;
}
export type SessionState = 'signed_in' | 'needs_sign_in' | 'signed_out';

export function createSessionManager(o: SessionManagerOptions) {
  let state: SessionState | 'unknown' = 'unknown';
  let inflight: Promise<string | null> | null = null;
  const log = (e: string) => { try { o.log?.(e); } catch { /* logging must never break sign-in */ } };

  async function resolve(): Promise<string | null> {
    if (state === 'needs_sign_in' || state === 'signed_out') return null;
    const s = await o.store.load();
    if (!s) { state = 'signed_out'; return null; }
    if (state === 'unknown') state = 'signed_in';
    if (s.expiresAt * 1000 > o.now()) return s.accessToken;
    log('session.refresh');
    let r: RefreshResult;
    try { r = await o.refresh(s.refreshToken); } catch { r = { ok: false, reason: 'network' }; }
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
      inflight ??= resolve().finally(() => { inflight = null; });
      return inflight;
    },
    state(): SessionState { return state === 'unknown' ? 'signed_in' : state; },
    /** Call after a successful sign-in so the manager reads the new session. */
    async adopt(s: Session): Promise<void> { await o.store.save(s); state = 'signed_in'; },
    async signOut(): Promise<void> {
      const s = await o.store.load().catch(() => null);
      if (s) { try { await o.revoke(s.refreshToken); } catch { log('session.revoke_failed'); } }
      await o.wipeCache();
      await o.store.clear();
      state = 'signed_out';
      log('session.signed_out');
    },
  };
}
export type SessionManager = ReturnType<typeof createSessionManager>;
