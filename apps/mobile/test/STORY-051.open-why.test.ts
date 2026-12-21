import { describe, expect, it } from 'vitest';
import { openEncryptedDbWhy, type RawDb } from '../src/offline/encrypted-db.ts';

const KEY = 'c'.repeat(64);
const run = (h: { version?: unknown; failOpen?: boolean; failKey?: boolean; failQuery?: boolean }) => openEncryptedDbWhy({
  path: 'x', keyHex: KEY,
  open: async (): Promise<RawDb> => {
    if (h.failOpen) throw new Error('boom');
    return {
      exec: async () => { if (h.failKey) throw new Error('boom'); },
      query: async () => { if (h.failQuery) throw new Error('boom'); return [{ cipher_version: h.version }]; },
      close: async () => {},
    };
  },
});
describe('STORY-051 L-B3-2 a refused open says why', () => {
  it('STORY-051 an empty cipher_version answer is "no_cipher" (sqlcipher_missing)', async () => {
    for (const version of ['', null, undefined, '  ']) expect(await run({ version }), String(version)).toEqual({ ok: false, reason: 'no_cipher' });
  });
  it('STORY-051 an open, key or query failure is "unreadable" (a damaged store), never "no_cipher"', async () => {
    for (const h of [{ failOpen: true }, { failKey: true }, { failQuery: true }]) expect(await run(h)).toEqual({ ok: false, reason: 'unreadable' });
  });
  it('STORY-051 a version answer opens', async () => { expect((await run({ version: '4.5.6' })).ok).toBe(true); });
});
