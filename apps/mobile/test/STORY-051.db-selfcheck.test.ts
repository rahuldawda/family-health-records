import { describe, expect, it } from 'vitest';
import { runDbSelfCheck } from '../src/offline/db-selfcheck.ts';
import type { RawDb } from '../src/offline/encrypted-db.ts';

const KEY = 'a'.repeat(64); const OTHER = 'b'.repeat(64);
/** A fake database that answers only after PRAGMA key with the right key. */
const ports = (o: { stored?: string | null; right?: string } = {}) => {
  const right = o.right ?? KEY; const stats = { opened: 0 };
  return {
    stats,
    open: async (): Promise<RawDb> => {
      stats.opened += 1; let ok = false;
      return {
        exec: async (sql: string) => { ok = sql.includes(right); },
        query: async (sql: string) => { if (sql.includes('cipher_version')) return [{ cipher_version: '4.5' }]; if (!ok) throw new Error('file is not a database'); return [{ n: 1 }]; },
        close: async () => {},
      };
    },
    storedKey: async () => (o.stored === undefined ? KEY : o.stored),
    randomKey: () => OTHER,
    wait: async () => {},
  };
};
describe('STORY-051 R1.3 the copy may be written a moment after the card is shown', () => {
  it('STORY-051 R1.3 a key that appears on the third try still passes', async () => {
    let n = 0; const p = ports(); expect(await runDbSelfCheck({ ...p, storedKey: async () => { n += 1; return n < 3 ? null : KEY; } })).toBe(true);
  });
});
describe('STORY-051 R1.3 the in-app database self-check', () => {
  it('STORY-051 R1.3 passes when the stored key opens the database and a random key does not', async () => { expect(await runDbSelfCheck(ports())).toBe(true); });
  it('STORY-051 R1.3 fails when the stored key does not open it (a plain or other-key file)', async () => { expect(await runDbSelfCheck(ports({ stored: OTHER }))).toBe(false); });
  it('STORY-051 R1.3 fails when no key is stored, and when a random key would open it (a plain database)', async () => {
    expect(await runDbSelfCheck(ports({ stored: null }))).toBe(false);
    expect(await runDbSelfCheck({ ...ports(), randomKey: () => KEY })).toBe(false);
  });
});

describe('STORY-051 R1.3 the self-check says how far it got (code-only steps)', () => {
  it('STORY-051 R1.3 a pass traces start, stored_open_ok, random_rejected, done; a failing stored key stops at stored_open_fail; the steps carry no key', async () => {
    const steps: string[] = []; const ok = ports(); await runDbSelfCheck({ ...ok, trace: (s) => steps.push(s) });
    expect(steps).toEqual(['start', 'stored_open_ok', 'random_rejected', 'done']);
    const bad: string[] = []; await runDbSelfCheck({ ...ports({ stored: OTHER }), trace: (s) => bad.push(s) });
    expect(bad).toEqual(['start', 'stored_open_fail', 'done']);
  });
});
