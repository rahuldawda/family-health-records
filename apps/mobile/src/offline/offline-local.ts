// S5-B3, security conditions (d) and (e): the two small facts an offline cold start needs and the saved cards do not hold: which look the person chose ('calm' or 'standard') and which profile is their own (an id, no name),
// both keyed by the account id. One secure-storage entry, never logged, wiped with the saved copy at every way out of the account, and ignored when it belongs to another account.
export interface LocalPort { get(name: string): Promise<string | null>; set(name: string, value: string): Promise<void>; delete(name: string): Promise<void> }
export const LOCAL_NAME = 'offline_local';
export type Local = { look: 'calm' | 'standard' | null; ownProfileId: string | null };

export function createOfflineLocal(port: LocalPort) {
  async function read(accountId: string): Promise<Local> {
    try {
      const raw = await port.get(LOCAL_NAME);
      const v: unknown = raw ? JSON.parse(raw) : null;
      if (typeof v !== 'object' || v === null) return { look: null, ownProfileId: null };
      const { a, m, o } = v as Record<string, unknown>;
      if (a !== accountId) return { look: null, ownProfileId: null };
      return { look: m === 'calm' || m === 'standard' ? m : null, ownProfileId: typeof o === 'string' && /^[A-Za-z0-9-]{1,64}$/.test(o) ? o : null };
    } catch { return { look: null, ownProfileId: null }; }
  }
  return {
    load: read,
    /** Merges the given facts into the entry of this account (another account's entry is replaced). */
    async save(accountId: string, patch: Partial<Local>): Promise<void> {
      try {
        const cur = await read(accountId);
        const next = { ...cur, ...patch };
        await port.set(LOCAL_NAME, JSON.stringify({ a: accountId, m: next.look, o: next.ownProfileId }));
      } catch { /* the next save tries again; an offline start then uses the Standard look */ }
    },
    async clear(): Promise<void> { try { await port.delete(LOCAL_NAME); } catch { /* the entry is ignored for any other account anyway */ } },
  };
}
export type OfflineLocal = ReturnType<typeof createOfflineLocal>;
