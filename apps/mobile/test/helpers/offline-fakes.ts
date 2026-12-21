// Fakes for the offline emergency store (S5-B3), shared by the STORY-051 and STORY-080 tests. No device, no expo-sqlite: the store and the session are driven through their ports.
import { vi } from 'vitest';
import { DB_FILE } from '../../src/offline/emergency-store.ts';

export const DIR = '/data/no_backup/fhr';
export const SECRET_TEXT = 'Zebulon Contactperson +91 70000 11223 Penicillin Hemoglobin';

export function memFs() {
  const files = new Map<string, string>();
  const ops: string[] = [];
  const o = {
    files, ops, failRemoveAt: 0, removes: 0, hold: null as null | Promise<void>,
    list: vi.fn(async (dir: string) => { ops.push(`list`); return [...files.keys()].filter((p) => p.startsWith(`${dir}/`)).map((p) => p.slice(dir.length + 1)); }),
    exists: vi.fn(async (p: string) => files.has(p)),
    write: vi.fn(async (p: string, t: string) => { ops.push(`write:${p.slice(DIR.length + 1)}`); files.set(p, t); }),
    remove: vi.fn(async (p: string) => {
      o.removes += 1; if (o.hold) await o.hold;
      if (o.failRemoveAt && o.removes === o.failRemoveAt) throw new Error(`locked ${SECRET_TEXT}`);
      ops.push(`remove:${p.slice(DIR.length + 1)}`); files.delete(p);
    }),
    touch(name: string) { files.set(`${DIR}/${name}`, 'x'); },
    names: () => [...files.keys()].map((p) => p.slice(DIR.length + 1)).sort(),
  };
  return o;
}

export function memSecure() {
  const m = new Map<string, string>(); const ops: string[] = [];
  return { m, ops, get: vi.fn(async (k: string) => m.get(k) ?? null), set: vi.fn(async (k: string, v: string) => { ops.push(`set:${k}`); m.set(k, v); }), delete: vi.fn(async (k: string) => { ops.push(`delete:${k}`); m.delete(k); }) };
}

/** An in-memory CardsDb. `cipher: false` makes openCards answer null (SQLCipher not active). `throwOnGet` simulates a wrong key or a failed page check. */
export function fakeCards(fs: ReturnType<typeof memFs>, o: { cipher?: boolean } = {}) {
  const state = { rows: new Map<string, Record<string, unknown>>(), account: null as string | null, throwOnGet: false, accountThrows: false, gets: 0, replaces: 0, opens: [] as { path: string; key: string }[], closes: 0 };
  const db = {
    accountId: vi.fn(async () => { if (state.accountThrows) throw new Error(SECRET_TEXT); return state.account; }),
    setAccountId: vi.fn(async (id: string) => { state.account = id; }),
    replaceAll: vi.fn(async (rows: Record<string, unknown>[]) => { state.replaces += 1; state.rows = new Map(rows.map((r) => [r.profile_id as string, { ...r }])); }),
    get: vi.fn(async (id: string) => { state.gets += 1; if (state.throwOnGet) throw new Error(`file is not a database ${SECRET_TEXT}`); const r = state.rows.get(id); return r ? { ...r } : null; }),
    ids: vi.fn(async () => [...state.rows.keys()].sort()),
    remove: vi.fn(async (id: string) => { state.rows.delete(id); }),
    close: vi.fn(async () => { state.closes += 1; }),
  };
  const openCards = vi.fn(async (path: string, key: string) => {
    state.opens.push({ path, key });
    if (o.cipher === false) return null;
    for (const n of [DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`]) fs.touch(n);
    return db;
  });
  return { state, db, openCards };
}

/** A server card row as the sync passes it on. */
export const serverCard = (profileId: string, over: Record<string, unknown> = {}) => ({
  profileId, profileName: 'Ravi Synthetic', birthDate: '1952-03-12', updatedAt: '2026-12-19T08:30:00.000Z',
  row: { blood_group: 'O+', allergies: ['Penicillin'], conditions: ['Asthma'], medicines: ['Salbutamol 100 mcg'], contact_name: 'Zebulon Contactperson', contact_relationship: 'Sister', contact_phone: '+91 70000 11223', contact_told_at: '2026-12-01T09:00:00.000Z', ...over },
});

export function bytes(seed: number, n = 32): Uint8Array { return Uint8Array.from({ length: n }, (_, i) => (seed + i * 7) & 255); }
export const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
