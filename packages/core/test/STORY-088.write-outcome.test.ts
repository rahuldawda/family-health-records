// STORY-088 / STORY-051: deleting, keeping and agreeing again with no answer read the state and go by it.
import { describe, expect, it, vi } from 'vitest';
import { agreeAgain, keepDeletedAccount, requestAccountDeletion } from '../src/index.ts';

const OPEN = { state: 'cancellable' as const, requested_at: '2026-12-23T00:00:00Z', cancel_until: '2026-12-30T00:00:00Z', delete_by: '2027-01-15T00:00:00Z', backups_gone_by: '2027-01-22T00:00:00Z' };
const lost = () => Promise.reject(new TypeError('timed out'));
const ports = (status: () => Promise<unknown>, request: () => Promise<{ status: number; body: unknown }> = lost) => ({
  request, status: status as never, signOutHere: vi.fn(async () => {}), wipeCache: vi.fn(async () => {}),
});

describe('STORY-088 delete my account with no answer', () => {
  it('STORY-088 goes on to "received" when the request is there', async () => {
    const p = ports(async () => OPEN);
    expect(await requestAccountDeletion(p, 'app')).toEqual({ ok: true, requestedAt: OPEN.requested_at, cancelUntil: OPEN.cancel_until, deleteBy: OPEN.delete_by, backupsGoneBy: OPEN.backups_gone_by });
    expect(p.wipeCache).toHaveBeenCalledOnce();
    expect(p.signOutHere).toHaveBeenCalledOnce();
  });
  it.each([['no request', async () => ({ state: 'none' })], ['unreadable', async () => null], ['the read fails too', lost]])(
    'STORY-088 keeps the device as it is when the status is: %s', async (_n, status) => {
      const p = ports(status);
      expect(await requestAccountDeletion(p, 'app')).toEqual({ ok: false, code: 'offline' });
      expect(p.wipeCache).not.toHaveBeenCalled();
      expect(p.signOutHere).not.toHaveBeenCalled();
    });
  it('STORY-088 does not read the status after an answered refusal', async () => {
    const status = vi.fn(async () => OPEN);
    expect(await requestAccountDeletion(ports(status, async () => ({ status: 500, body: null })), 'app')).toEqual({ ok: false, code: 'failed' });
    expect(status).not.toHaveBeenCalled();
  });
});

describe('STORY-088 "Keep my account" with no answer', () => {
  const run = (cancel: 'ok' | 'offline' | 'failed', status: () => Promise<unknown>) => keepDeletedAccount({ cancel: async () => cancel, status: status as never });
  it('STORY-088 is kept when the request is gone', async () => { expect(await run('offline', async () => ({ state: 'none' }))).toBe('ok'); });
  it.each([['still open', async () => OPEN], ['unreadable', async () => null], ['the read fails too', lost]])(
    'STORY-088 says only that it needs a connection when the status is: %s', async (_n, status) => { expect(await run('offline', status)).toBe('offline'); });
  it('STORY-088 believes an answer', async () => {
    const status = vi.fn(async () => ({ state: 'none' }));
    expect(await run('failed', status)).toBe('failed');
    expect(status).not.toHaveBeenCalled();
  });
});

describe('STORY-088 agreeing again with no answer', () => {
  const run = (code: 'offline' | 'consent_missing', consent: () => Promise<unknown>) => agreeAgain({ record: async () => ({ ok: false as const, code }), consent: consent as never }, 'v2');
  it('STORY-088 goes on when the consent is recorded', async () => { expect(await run('offline', async () => ({ textVersion: 'v2', grantedAt: 'x' }))).toEqual({ ok: true }); });
  it.each([['an older text', async () => ({ textVersion: 'v1', grantedAt: 'x' })], ['nothing', async () => null], ['the read fails too', lost]])(
    'STORY-088 stays when what is read is: %s', async (_n, consent) => { expect(await run('offline', consent)).toEqual({ ok: false, code: 'offline' }); });
  it('STORY-088 believes an answer', async () => {
    const consent = vi.fn(async () => ({ textVersion: 'v2', grantedAt: 'x' }));
    expect(await run('consent_missing', consent)).toEqual({ ok: false, code: 'consent_missing' });
    expect(consent).not.toHaveBeenCalled();
  });
});
