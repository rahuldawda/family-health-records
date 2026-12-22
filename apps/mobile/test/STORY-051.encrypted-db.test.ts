// STORY-051 and security R1, R2 (S5-B3, Android): the offline store opens only when SQLCipher is really active. Module under test: apps/mobile/src/offline/encrypted-db.ts
//   openEncryptedDb({ open(path): Promise<RawDb>, path, keyHex }) -> Promise<{ ok: true, db: RawDb } | { ok: false }>      RawDb = { exec(sql), query(sql) -> rows, close() }
//   On every open, in this order and with nothing in between: open the file, `PRAGMA key` with the 64-hex key as the FIRST statement on the handle, then `PRAGMA cipher_version`. An empty, null or missing
//   answer, or any failure, closes the handle and answers { ok: false } (the store then deletes the file, keeps no copy and logs offline_store_unavailable). Nothing is ever thrown, logged or printed; the
//   key is in the one PRAGMA key statement and nowhere else. The real adapter wraps expo-sqlite (useSQLCipher); the proof on the device is e2e/mobile/STORY-051-device-checks.sh. Contract: docs/testing/s5/S5-B3.md.
import { describe, expect, it, vi } from 'vitest';
import { openEncryptedDb } from '../src/offline/encrypted-db.ts';
import { SECRET_TEXT, bytes, hex } from './helpers/offline-fakes.ts';

const KEY = hex(bytes(11));
function raw(o: { cipher?: unknown; failKey?: boolean; failQuery?: boolean; failOpen?: boolean } = {}) {
  const log: string[] = []; let closed = 0;
  const h = {
    log, get closed() { return closed; },
    exec: vi.fn(async (sql: string) => { log.push(sql); if (o.failKey && /pragma key/i.test(sql)) throw new Error(`bad key ${SECRET_TEXT} ${KEY}`); }),
    query: vi.fn(async (sql: string) => { log.push(sql); if (/pragma key/i.test(sql) && o.failKey) throw new Error(`bad key ${KEY}`); if (o.failQuery) throw new Error(`no such ${SECRET_TEXT}`); if (/cipher_version/i.test(sql)) return o.cipher === undefined ? [{ cipher_version: '4.17.0 community' }] : (o.cipher as Record<string, unknown>[]); return []; }),
    close: vi.fn(async () => { closed += 1; }),
  };
  return { h, open: vi.fn(async (_p: string) => { if (o.failOpen) throw new Error(`cannot open ${SECRET_TEXT}`); return h; }) };
}
const run = (o?: Parameters<typeof raw>[0]) => { const r = raw(o); return { r, result: openEncryptedDb({ open: r.open, path: '/data/no_backup/fhr/emergency-cards.db', keyHex: KEY }) }; };

describe('STORY-051 R1 SQLCipher is checked on every open, in a fixed order', () => {
  it('STORY-051 R1 the file is opened at the given path, PRAGMA key is the first statement and carries the key, PRAGMA cipher_version is the second, and nothing else runs', async () => {
    const { r, result } = run(); const res = await result;
    expect(r.open).toHaveBeenCalledWith('/data/no_backup/fhr/emergency-cards.db');
    expect(r.h.log).toHaveLength(2); expect(r.h.log[0]).toMatch(/^\s*pragma\s+key\s*=/i); expect(r.h.log[0]).toContain(KEY); expect(r.h.log[1]).toMatch(/^\s*pragma\s+cipher_version\s*;?\s*$/i);
    expect(res.ok).toBe(true); if (res.ok) expect(res.db).toBe(r.h); expect(r.h.close).not.toHaveBeenCalled();
  });
  it.each([['no rows', []], ['an empty text', [{ cipher_version: '' }]], ['null', [{ cipher_version: null }]], ['a row with no value', [{}]], ['a number', [{ cipher_version: 4 }]], ['spaces', [{ cipher_version: '   ' }]]])('STORY-051 R1 cipher_version with %s: no cache: the handle is closed, nothing else was run, { ok: false }', async (_n, cipher) => {
    const { r, result } = run({ cipher }); expect(await result).toEqual({ ok: false });
    expect(r.h.log).toHaveLength(2); expect(r.h.close).toHaveBeenCalledTimes(1);
  });
  it('STORY-051 R1 the cipher_version query fails (a plain SQLite does not know it, or the key is wrong): { ok: false }, closed, nothing thrown', async () => {
    const { r, result } = run({ failQuery: true }); expect(await result).toEqual({ ok: false }); expect(r.h.close).toHaveBeenCalledTimes(1);
  });
  it('STORY-051 R1 PRAGMA key fails: no further statement, closed, { ok: false }', async () => {
    const { r, result } = run({ failKey: true }); expect(await result).toEqual({ ok: false }); expect(r.h.log).toHaveLength(1); expect(r.h.close).toHaveBeenCalledTimes(1);
  });
  it('STORY-051 R1 the file cannot be opened at all: { ok: false }, nothing thrown', async () => {
    const { result } = run({ failOpen: true }); expect(await result).toEqual({ ok: false });
  });
  it('STORY-051 R1 a handle that cannot be closed does not turn the answer into a throw', async () => {
    const r = raw({ cipher: [] }); r.h.close.mockRejectedValueOnce(new Error('x'));
    expect(await openEncryptedDb({ open: r.open, path: '/p', keyHex: KEY })).toEqual({ ok: false });
  });
});

describe('STORY-051 R2 the key is used once and leaks nowhere', () => {
  it('STORY-051 R2 the key text is in the PRAGMA key statement only; no other statement, no result and no console line holds it, whatever fails', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    for (const o of [{}, { cipher: [] }, { failKey: true }, { failQuery: true }, { failOpen: true }]) {
      const { r, result } = run(o); const res = await result;
      expect(r.h.log.slice(1).join(' ')).not.toContain(KEY); expect(JSON.stringify({ ok: res.ok })).not.toContain(KEY);
    }
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
  it('STORY-051 R2 the key must be 64 hex characters (32 bytes): anything else is refused before the file is opened', async () => {
    for (const bad of ['', 'abc', 'g'.repeat(64), KEY.slice(1), `${KEY}00`]) {
      const r = raw(); expect(await openEncryptedDb({ open: r.open, path: '/p', keyHex: bad })).toEqual({ ok: false }); expect(r.open).not.toHaveBeenCalled();
    }
  });
});
