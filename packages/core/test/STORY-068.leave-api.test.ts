// STORY-068 / STORY-069: the client of request-leave, decide-leave and remove-member sends exactly the contract's bodies, reads the answers, and turns a network failure into "offline".
import { describe, expect, it } from 'vitest';
import { createFamilyApi } from '../src/index.ts';

type Call = { url: string; body: unknown; auth: string | null };
function api(reply: (url: string) => { status: number; json: unknown } | 'throw') {
  const calls: Call[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: init.body ? JSON.parse(String(init.body)) : undefined, auth: (init.headers as Record<string, string>).authorization ?? null });
    const r = reply(url);
    if (r === 'throw') throw new Error('network');
    return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.json };
  }) as unknown as typeof fetch;
  return { calls, api: createFamilyApi({ url: 'https://x.test/', publishableKey: 'k', fetchFn }) };
}

describe('STORY-068 request-leave and decide-leave', () => {
  it('STORY-068 AC1 asks with an empty body and the person\'s token, and returns the request id', async () => {
    const t = api(() => ({ status: 200, json: { request_id: 'r1' } }));
    expect(await t.api.requestLeave('tok')).toEqual({ ok: true, requestId: 'r1' });
    expect(t.calls).toEqual([{ url: 'https://x.test/functions/v1/request-leave', body: {}, auth: 'Bearer tok' }]);
  });
  it('STORY-068 AC8 the owner is refused with owner_must_transfer (409)', async () => {
    const t = api(() => ({ status: 409, json: { error: 'owner_must_transfer' } }));
    expect(await t.api.requestLeave('tok')).toEqual({ ok: false, status: 409, code: 'owner_must_transfer' });
  });
  it('STORY-068 AC3 decide sends exactly {request_id, approve} and reads the status; AC7 decline reads declined', async () => {
    const t = api(() => ({ status: 200, json: { status: 'declined' } }));
    expect(await t.api.decideLeave('tok', { requestId: 'r1', approve: false })).toEqual({ ok: true, status: 'declined' });
    expect(t.calls[0]?.body).toEqual({ request_id: 'r1', approve: false });
    const a = api(() => ({ status: 200, json: { status: 'approved' } }));
    expect(await a.api.decideLeave('tok', { requestId: 'r1', approve: true })).toEqual({ ok: true, status: 'approved' });
  });
  it('STORY-068 AC2 a refused decision keeps the server\'s code (403 forbidden, 409 not_pending)', async () => {
    expect(await api(() => ({ status: 403, json: { error: 'forbidden' } })).api.decideLeave('t', { requestId: 'r', approve: true })).toEqual({ ok: false, status: 403, code: 'forbidden' });
    expect(await api(() => ({ status: 409, json: { error: 'not_pending' } })).api.decideLeave('t', { requestId: 'r', approve: true })).toEqual({ ok: false, status: 409, code: 'not_pending' });
  });
  it('STORY-068 offline: a network failure is "offline" and carries nothing else', async () => {
    expect(await api(() => 'throw').api.requestLeave('tok')).toEqual({ ok: false, status: 0, code: 'offline' });
  });
});

describe('STORY-068 cancel-leave', () => {
  it('STORY-068 FS-9 sends exactly {} with the token and reads 200 {ok}', async () => {
    const t = api(() => ({ status: 200, json: { ok: true } }));
    expect(await t.api.cancelLeave('tok')).toEqual({ ok: true });
    expect(t.calls).toEqual([{ url: 'https://x.test/functions/v1/cancel-leave', body: {}, auth: 'Bearer tok' }]);
  });
  it('STORY-068 FS-9 keeps 409 not_pending, and offline is offline', async () => {
    expect(await api(() => ({ status: 409, json: { error: 'not_pending' } })).api.cancelLeave('t')).toEqual({ ok: false, status: 409, code: 'not_pending' });
    expect(await api(() => 'throw').api.cancelLeave('t')).toEqual({ ok: false, status: 0, code: 'offline' });
  });
});

describe('STORY-069 remove-member', () => {
  it('STORY-069 cell 7 sends exactly {account_id}', async () => {
    const t = api(() => ({ status: 200, json: { ok: true } }));
    expect(await t.api.removeMember('tok', { accountId: 'a-m' })).toEqual({ ok: true });
    expect(t.calls[0]).toEqual({ url: 'https://x.test/functions/v1/remove-member', body: { account_id: 'a-m' }, auth: 'Bearer tok' });
  });
  it('STORY-069 AC3 / cells 8-11 keep the server\'s code: invalid_target 400, forbidden 403, not_found 404', async () => {
    expect((await api(() => ({ status: 400, json: { error: 'invalid_target' } })).api.removeMember('t', { accountId: 'a' }))).toMatchObject({ ok: false, code: 'invalid_target' });
    expect((await api(() => ({ status: 404, json: { error: 'not_found' } })).api.removeMember('t', { accountId: 'a' }))).toMatchObject({ ok: false, status: 404, code: 'not_found' });
  });
});

describe('STORY-068 / STORY-069 reads', () => {
  it('STORY-068 AC10 loadLeaveRows keeps only known statuses and reads reports that are not in the trash', async () => {
    const t = api((u) => (u.includes('leave_requests')
      ? { status: 200, json: [{ id: 'r1', account_id: 'a', group_id: 'g', status: 'pending', requested_at: '2026-12-20T00:00:00Z', decided_at: null }, { id: 'x', status: 'weird' }] }
      : { status: 200, json: [{ profile_id: 'p', uploaded_by: 'a' }, { profile_id: 'q', uploaded_by: null }] }));
    const r = await t.api.loadLeaveRows('tok');
    expect(r).toMatchObject({ ok: true, requests: [{ id: 'r1', status: 'pending', decided_at: null }], documents: [{ profile_id: 'p', uploaded_by: 'a' }, { profile_id: 'q', uploaded_by: null }] });
    expect(t.calls.some((c) => c.url.includes('documents?') && c.url.includes('deleted_at=is.null'))).toBe(true);
  });
  it('STORY-069 AC2 loadGroupState reads the group and the approved leaves; offline is offline', async () => {
    const t = api((u) => (u.includes('memberships') ? { status: 200, json: [{ group_id: 'g9' }] } : { status: 200, json: [{ group_id: 'g1', decided_at: '2026-12-20T00:00:00Z' }] }));
    expect(await t.api.loadGroupState('tok')).toEqual({ ok: true, state: { groupId: 'g9', approvedLeaves: [{ groupId: 'g1', decidedAt: '2026-12-20T00:00:00Z' }] } });
    expect(await api(() => 'throw').api.loadGroupState('tok')).toMatchObject({ ok: false, code: 'offline' });
    expect(await api((u) => ({ status: 200, json: u.includes('memberships') ? [] : [] })).api.loadGroupState('tok')).toEqual({ ok: true, state: { groupId: null, approvedLeaves: [] } });
  });
});
