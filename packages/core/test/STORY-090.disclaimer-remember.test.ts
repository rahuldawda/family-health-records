// STORY-090 (S5-B5, Decision 8): once the server has said "acknowledged", the device remembers it, so a later start with no connection does not show the step again.
import { describe, expect, it } from 'vitest';
import { createDisclaimerAck } from '../src/disclaimer-ack.ts';

const V = 'disclaimer-ca2e694a';
const make = (rows: { versions: string[]; agreedAt: string | null } | null) => {
  const flags = new Set<string>();
  const ack = createDisclaimerAck({
    version: V, readQueue: async () => null, writeQueue: async () => {}, removeQueue: async () => {},
    localFlag: { get: async (a, v) => flags.has(`${a}:${v}`), set: async (a, v) => { flags.add(`${a}:${v}`); } },
    token: async () => 't', read: async () => rows, send: async () => 'offline', now: () => '2026-12-22T00:00:00Z',
  });
  return { ack, flags };
};

describe('STORY-090 the device remembers a server-confirmed acknowledgement', () => {
  it('STORY-090 online check: the server says acknowledged, so Home opens and the device remembers', async () => {
    const m = make({ versions: [V], agreedAt: '2026-12-20T10:00:00Z' });
    expect((await m.ack.check('a')).needed).toBe(false);
    expect(m.flags.has(`a:${V}`)).toBe(true);
  });
  it('STORY-090 a later start with no answer from the server does not show the step', async () => {
    const m = make({ versions: [V], agreedAt: null });
    await m.ack.check('a');
    const offline = createDisclaimerAck({
      version: V, readQueue: async () => null, writeQueue: async () => {}, removeQueue: async () => {},
      localFlag: { get: async (a, v) => m.flags.has(`${a}:${v}`), set: async () => {} },
      token: async () => null, read: async () => null, send: async () => 'offline', now: () => 'x',
    });
    expect((await offline.check('a')).needed).toBe(false);
  });
  it('STORY-090 the memory is per account: another account offline still meets the step', async () => {
    const m = make({ versions: [V], agreedAt: null });
    await m.ack.check('a');
    const other = createDisclaimerAck({
      version: V, readQueue: async () => null, writeQueue: async () => {}, removeQueue: async () => {},
      localFlag: { get: async (a, v) => m.flags.has(`${a}:${v}`), set: async () => {} },
      token: async () => null, read: async () => null, send: async () => 'offline', now: () => 'x',
    });
    expect((await other.check('b')).needed).toBe(true);
  });
  it('STORY-090 nothing acknowledged on the server: nothing is remembered and the step shows', async () => {
    const m = make({ versions: [], agreedAt: null });
    expect((await m.ack.check('a')).needed).toBe(true);
    expect(m.flags.size).toBe(0);
  });
});
