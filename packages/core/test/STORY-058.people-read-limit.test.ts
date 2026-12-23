// STORY-058: the reads behind "Whose reports?" and the reconnect checks end. A request sent on a half-up network (airplane mode just switched off) may never be answered, and React Native's
// Android client has no timeout of its own, so without a limit the people stay "loading" for ever: no person button, no message, no "Try again".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';
import { syncGroupMembership } from '../src/group-sync.ts';
import { createPersonChoice, personChoicePort } from '../src/person-choice.ts';

const ME = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;
const LIMIT = 10_000;

/** A request nobody answers: it ends only if the caller aborts it. `net.up` answers every later request. */
function network(net: { up: boolean; silent?: RegExp }) {
  const answer = (url: string): unknown =>
    url.includes('list-withdrawn') ? { profiles: [] }
      : url.includes('/memberships') ? [{ account_id: ME, group_id: 'g', role: 'member', own_profile_id: 'p1' }]
        : url.includes('/profiles') ? [{ id: 'p1', full_name: 'Asha Synthetic', date_of_birth: '1980-01-01', account_id: ME, managed_by: null, approved_at: '2026-01-01', relationship: null },
          { id: 'p2', full_name: 'Meena Synthetic', date_of_birth: '1950-01-01', account_id: null, managed_by: ME, approved_at: '2026-01-01', relationship: null }]
          : [{ person_choice_profile_id: 'p2', reports_choice_profile_id: 'p2', reports_choice_everyone: false }];
  return ((url: string, init?: RequestInit) => {
    if (net.up && !net.silent?.test(url)) return Promise.resolve(new Response(JSON.stringify(answer(url)), { status: 200 }));
    return new Promise<Response>((_, reject) => {
      // as React Native's fetch: a signal already aborted rejects at once
      if (init?.signal?.aborted) reject(new Error('aborted'));
      else init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    });
  }) as unknown as typeof fetch;
}
const api = (net: { up: boolean; silent?: RegExp }) => createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: network(net), startupTimeoutMs: LIMIT });

async function after<T>(p: Promise<T>, ms: number): Promise<T | 'still waiting'> {
  let out: T | 'still waiting' = 'still waiting';
  void p.then((v) => { out = v; });
  await vi.advanceTimersByTimeAsync(ms);
  return out;
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('STORY-058 the people load ends when the server never answers', () => {
  it('STORY-058 each read ends as "could not be read"', async () => {
    const a = api({ up: false });
    expect(await after(a.loadFamilyRows(TOKEN), LIMIT)).toMatchObject({ ok: false, code: 'offline' });
    expect(await after(a.readPersonChoice(TOKEN, ME), LIMIT)).toBeNull();
    expect(await after(a.listWithdrawn(TOKEN), LIMIT)).toMatchObject({ ok: false, status: 0 });
    expect(await after(a.loadGroupState(TOKEN), LIMIT)).toMatchObject({ ok: false, status: 0 });
    expect(await after(a.offlineEmergencyCards(TOKEN), LIMIT)).toEqual({ ok: false, code: 'offline' });
  });

  it('STORY-058 the controller reaches the error state, and "Try again" then brings the people and the stored pick', async () => {
    const net = { up: false };
    const choice = createPersonChoice(personChoicePort(api(net), async () => TOKEN));
    await after(choice.load(), LIMIT);
    expect(choice.state().status).toBe('error');
    net.up = true;
    await after(choice.load(), 0);
    expect(choice.state()).toMatchObject({ status: 'ready', stored: { person: 'p2' } });
    expect(choice.state().people).toHaveLength(2);
  });

  it('STORY-058 a silent list-withdrawn read does not hold the people back for ever', async () => {
    const choice = createPersonChoice(personChoicePort(api({ up: true, silent: /list-withdrawn/ }), async () => TOKEN));
    // the stored person here has no sign-in, so the list is asked once more before anybody is shown (security L1)
    await after(choice.load(), 2 * LIMIT);
    expect(choice.state().status).toBe('error');
  });

  it('STORY-058 a family check nobody answers is "offline": nothing is cleared and nobody is signed out', async () => {
    const a = api({ up: false });
    const clear = vi.fn(async () => {}); const signOut = vi.fn(async () => {});
    const done = syncGroupMembership({
      load: async () => ({ accountId: ME, groupId: 'g', since: '2026-01-01' }), save: async () => {}, clear, signOut, accountId: async () => ME, now: () => '2026-12-23T00:00:00Z',
      readState: async () => { const r = await a.loadGroupState(TOKEN); if (!r.ok) throw Object.assign(new Error('not read'), { status: r.status }); return r.state; },
    });
    expect(await after(done, LIMIT)).toBe('offline');
    expect(clear).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });
});
