// Browser session store for the core session manager. localStorage holds the access and refresh token only (no health data: ADR-006
// item 8). Sign-out and a refused refresh remove it. Anything that does not look like a session is treated as no session.
import type { Session, SessionStore } from '@fhr/core';

const KEY = 'fhr.session';
export interface KeyValue { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

export function createSessionStore(storage: KeyValue): SessionStore {
  return {
    async load(): Promise<Session | null> {
      try {
        const raw = storage.getItem(KEY);
        if (!raw) return null;
        const v = JSON.parse(raw) as Partial<Session>;
        return typeof v.accessToken === 'string' && typeof v.refreshToken === 'string' && typeof v.expiresAt === 'number'
          ? { accessToken: v.accessToken, refreshToken: v.refreshToken, expiresAt: v.expiresAt }
          : null;
      } catch { return null; }
    },
    async save(s: Session): Promise<void> { storage.setItem(KEY, JSON.stringify(s)); },
    async clear(): Promise<void> { storage.removeItem(KEY); },
  };
}
