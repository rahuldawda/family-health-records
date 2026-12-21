// STORY-088 AC1, AC3, AC9, AC10, AC12 on the device (slice 4, PR S4-10): what the app does when the user confirms "Delete my account", and what it does at the next sign-in.
// Module under test: packages/core/src/account-deletion.ts, exporting
//   requestAccountDeletion(ports, channel) -> { ok: true, requestedAt, cancelUntil, deleteBy, backupsGoneBy } | { ok: false, code: 'owner_must_transfer' | 'managed_profiles_remain' (+ count) | 'offline' | 'failed' }
//     ports = { request(channel) -> { status, body } (the Edge Function answer; a rejected promise is a network failure), signOutHere(), wipeCache() }
//   afterSignIn(status | null) -> 'family' | 'pending' | 'locked' | 'retry'      status = the answer of my_deletion_status(): { state: 'none' | 'cancellable' | 'locked', delete_by?, cancel_until? }
//   afterKeep() -> 'consent'        (cancelling a request is followed by the consent screens CN-1 to CN-4, never straight by the family)
// Contract: docs/testing/s4/S4-10.md.
import { describe, expect, it } from 'vitest';
import { afterKeep, afterSignIn, requestAccountDeletion } from '../src/account-deletion.ts';

const DAY = 86_400_000;
const T = '2026-12-20T10:00:00.000Z';
const iso = (ms: number) => new Date(Date.parse(T) + ms).toISOString();
const okBody = { requested_at: T, cancel_until: iso(7 * DAY), delete_by: iso(23 * DAY), backups_gone_by: iso(30 * DAY) };

function ports(o: { answer?: { status: number; body: unknown } | Error; wipe?: 'ok' | Error; signOut?: 'ok' | Error } = {}) {
  const calls: string[] = [];
  return {
    calls,
    p: {
      request: async (channel: string) => { calls.push(`request:${channel}`); const a = o.answer ?? { status: 200, body: okBody }; if (a instanceof Error) throw a; return a; },
      signOutHere: async () => { calls.push('signOut'); if (o.signOut instanceof Error) throw o.signOut; },
      wipeCache: async () => { calls.push('wipe'); if (o.wipe instanceof Error) throw o.wipe; },
    },
  };
}

describe('STORY-088 AC1, AC3, AC9 the request', () => {
  it('STORY-088 AC1 one request with the channel, then the cache is wiped and this device is signed out, and the dates of the server come back as they were sent', async () => {
    const w = ports();
    const r = await requestAccountDeletion(w.p as never, 'app');
    expect(r).toEqual({ ok: true, requestedAt: T, cancelUntil: iso(7 * DAY), deleteBy: iso(23 * DAY), backupsGoneBy: iso(30 * DAY) });
    expect(w.calls[0]).toBe('request:app');
    expect(w.calls.slice(1).sort()).toEqual(['signOut', 'wipe']);
  });

  it.each(['app', 'web'] as const)('STORY-088 AC2 the channel %s is passed on', async (channel) => {
    const w = ports();
    await requestAccountDeletion(w.p as never, channel);
    expect(w.calls[0]).toBe(`request:${channel}`);
  });

  it('STORY-088 AC3 nothing is wiped and nobody is signed out before the server has said yes', async () => {
    const w = ports();
    const order: string[] = [];
    await requestAccountDeletion({ ...w.p, request: async (c: string) => { order.push('request'); return w.p.request(c); }, wipeCache: async () => { order.push('wipe'); }, signOutHere: async () => { order.push('signOut'); } } as never, 'app');
    expect(order[0]).toBe('request');
  });

  it('STORY-088 AC10 a sole owner who still looks after people (decision Q3): managed_profiles_remain with the number, nothing wiped, nobody signed out', async () => {
    const w = ports({ answer: { status: 409, body: { error: 'managed_profiles_remain', count: 2 } } });
    expect(await requestAccountDeletion(w.p as never, 'app')).toEqual({ ok: false, code: 'managed_profiles_remain', count: 2 });
    expect(w.calls).toEqual(['request:app']);
  });

  it('STORY-088 AC10 managed_profiles_remain without a usable number is still that code, with count 0 never guessed as a success', async () => {
    const w = ports({ answer: { status: 409, body: { error: 'managed_profiles_remain' } } });
    const r = await requestAccountDeletion(w.p as never, 'app');
    expect(r).toMatchObject({ ok: false, code: 'managed_profiles_remain' });
    expect(w.calls).toEqual(['request:app']);
  });

  it('STORY-088 AC10 the owner of a family with other members: owner_must_transfer, and nothing is wiped, nobody is signed out', async () => {
    const w = ports({ answer: { status: 409, body: { error: 'owner_must_transfer' } } });
    expect(await requestAccountDeletion(w.p as never, 'app')).toEqual({ ok: false, code: 'owner_must_transfer' });
    expect(w.calls).toEqual(['request:app']);
  });

  it('STORY-088 offline: a network failure is "offline", nothing is wiped, nobody is signed out (the request needs a connection)', async () => {
    const w = ports({ answer: new TypeError('Failed to fetch') });
    expect(await requestAccountDeletion(w.p as never, 'app')).toEqual({ ok: false, code: 'offline' });
    expect(w.calls).toEqual(['request:app']);
  });

  it.each([[401, { error: 'unauthorized' }], [400, { error: 'bad_request' }], [500, { error: 'server_error' }], [503, null], [200, { nope: 1 }], [200, null], [200, { ...okBody, requested_at: 'yesterday' }]])(
    'STORY-088 an answer of %i %j that is not a proper yes is "failed": nothing is wiped, nobody is signed out', async (status, body) => {
      const w = ports({ answer: { status, body } });
      expect(await requestAccountDeletion(w.p as never, 'app')).toEqual({ ok: false, code: 'failed' });
      expect(w.calls).toEqual(['request:app']);
    });

  it('STORY-088 AC3 if the cache cannot be wiped, the device is still signed out and the request still stands: ok', async () => {
    const w = ports({ wipe: new Error('disk') });
    const r = await requestAccountDeletion(w.p as never, 'app');
    expect(r.ok).toBe(true);
    expect(w.calls).toContain('signOut');
  });

  it('STORY-088 AC3 if signing out here fails, the cache is still wiped and the request still stands: ok (the server has already signed every device out)', async () => {
    const w = ports({ signOut: new Error('x') });
    const r = await requestAccountDeletion(w.p as never, 'app');
    expect(r.ok).toBe(true);
    expect(w.calls).toContain('wipe');
  });

  it('STORY-088 a double tap sends one request: a second call while the first is running gets the same answer', async () => {
    const w = ports();
    const [a, b] = await Promise.all([requestAccountDeletion(w.p as never, 'app'), requestAccountDeletion(w.p as never, 'app')]);
    expect(a).toEqual(b);
    expect(w.calls.filter((c) => c.startsWith('request')).length).toBe(1);
  });
});

describe('STORY-088 AC12 what the next sign-in shows', () => {
  it('STORY-088 AC12 no request: the normal flow; a request under 7 days: the one screen "Keep my account?"; from day 8: the locked screen', () => {
    expect(afterSignIn({ state: 'none' })).toBe('family');
    expect(afterSignIn({ state: 'cancellable', delete_by: iso(23 * DAY), cancel_until: iso(7 * DAY) })).toBe('pending');
    expect(afterSignIn({ state: 'locked', delete_by: iso(23 * DAY) })).toBe('locked');
  });

  it('STORY-088 AC12 a status that could not be read, or is not one of the three states, never opens the family: "retry"', () => {
    for (const s of [null, undefined, {}, { state: 'weird' }, { state: 5 }, 'none', []]) expect(afterSignIn(s as never), JSON.stringify(s)).toBe('retry');
  });

  it('STORY-088 AC12 keeping the account goes to the consent screens, not to the family (consent_records is append-only: the person agrees again)', () => {
    expect(afterKeep()).toBe('consent');
  });
});
