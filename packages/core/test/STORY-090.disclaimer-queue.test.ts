// STORY-090 AC2 (S5-B5, core): the offline acknowledgement queue. Plan: docs/testing/s5/S5-B5.md (DS-7, DS-15). Rules: docs/security/S5-B5-plan.md rule 3.2 (fce8c85) and docs/design/contracts/S5-B5.md Decision 8.
// One item, one key `fhr.disclaimerAck`, value {accountId, textVersion, ackedAt} and nothing else. `ackedAt` is for the screen only and is never sent: the server's granted_at is its own now().
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/disclaimer-ack.ts
//   export const DISCLAIMER_QUEUE_KEY = 'fhr.disclaimerAck'
//   export interface QueuedAck { accountId: string; textVersion: string; ackedAt: string }          ackedAt is an ISO instant
//   queueAck(raw: string | null, a: QueuedAck): string                          the value to store: a valid item for the same account and version keeps its EARLIER ackedAt; another account's or version's item is replaced
//   parseQueued(raw: string | null, o: { accountId: string; currentVersion: string }): { item: QueuedAck | null; discard: boolean }
//        discard is true for anything that is not the signed-in account's item for the current version (another account, an old version, damaged JSON, an extra field, a bad time)
//   flushQueued(d: { read(): string | null; remove(): void; accountId: string; currentVersion: string; call(textVersion: string): Promise<boolean> }): Promise<'none' | 'sent' | 'kept' | 'refused'>
//        call rejects with { code: 'disclaimer_version' } when the wording changed meanwhile ('refused': the item is removed and the step shows again); any other rejection keeps the item ('kept')
import { describe, expect, it, vi } from 'vitest';
import { DISCLAIMER_QUEUE_KEY, flushQueued, parseQueued, queueAck, type QueuedAck } from '../src/disclaimer-ack.ts';

const CUR = 'disclaimer-bbbbbbb2';
const A = 'acct-a';
const item = (o: Partial<QueuedAck> = {}): QueuedAck => ({ accountId: A, textVersion: CUR, ackedAt: '2026-12-21T10:00:00.000Z', ...o });
const parse = (raw: string | null, accountId = A, currentVersion = CUR) => parseQueued(raw, { accountId, currentVersion });

describe('STORY-090 the queued item', () => {
  it('STORY-090 the key is fhr.disclaimerAck', () => expect(DISCLAIMER_QUEUE_KEY).toBe('fhr.disclaimerAck'));
  it('STORY-090 the stored value holds exactly accountId, textVersion and ackedAt: no name, no profile, no health data', () => {
    expect(Object.keys(JSON.parse(queueAck(null, item()))).sort()).toEqual(['accountId', 'ackedAt', 'textVersion']);
  });
  it('STORY-090 a stored value reads back as the same item for the same account and version', () => {
    expect(parse(queueAck(null, item()))).toEqual({ item: item(), discard: false });
  });
});

describe('STORY-090 the queue keeps the earliest time', () => {
  it('STORY-090 a second tap for the same account and version keeps the earlier time, whichever order they come in', () => {
    const early = item({ ackedAt: '2026-12-21T09:00:00.000Z' });
    const late = item({ ackedAt: '2026-12-21T11:00:00.000Z' });
    expect(parse(queueAck(queueAck(null, early), late)).item!.ackedAt).toBe(early.ackedAt);
    expect(parse(queueAck(queueAck(null, late), early)).item!.ackedAt).toBe(early.ackedAt);
  });
  it('STORY-090 three taps still make one item', () => {
    const raw = [item({ ackedAt: '2026-12-21T09:30:00.000Z' }), item({ ackedAt: '2026-12-21T09:00:00.000Z' }), item({ ackedAt: '2026-12-21T10:00:00.000Z' })].reduce<string | null>((r, a) => queueAck(r, a), null)!;
    expect(JSON.parse(raw)).toEqual(item({ ackedAt: '2026-12-21T09:00:00.000Z' }));
  });
  it('STORY-090 an item of another account is replaced, not merged: the earlier time of someone else is never kept', () => {
    const other = queueAck(null, item({ accountId: 'acct-b', ackedAt: '2020-01-01T00:00:00.000Z' }));
    expect(JSON.parse(queueAck(other, item()))).toEqual(item());
  });
  it('STORY-090 an item for an older wording is replaced by the new one', () => {
    const old = queueAck(null, item({ textVersion: 'disclaimer-aaaaaaa1', ackedAt: '2020-01-01T00:00:00.000Z' }));
    expect(JSON.parse(queueAck(old, item()))).toEqual(item());
  });
  it('STORY-090 a damaged stored value is replaced by the new item', () => {
    expect(JSON.parse(queueAck('{not json', item()))).toEqual(item());
  });
});

describe('STORY-090 what is ignored and deleted', () => {
  it.each([
    ['another account', queueAck(null, item({ accountId: 'acct-b' }))],
    ['an older wording', queueAck(null, item({ textVersion: 'disclaimer-aaaaaaa1' }))],
    ['damaged text', '{nope'],
    ['an empty string', ''],
    ['an array', '[]'],
    ['an extra field (a name)', JSON.stringify({ ...item(), name: 'Asha Rao' })],
    ['a missing field', JSON.stringify({ accountId: A, textVersion: CUR })],
    ['a time that is not a time', JSON.stringify(item({ ackedAt: 'yesterday' }))],
    ['fields of the wrong type', JSON.stringify({ accountId: 5, textVersion: CUR, ackedAt: '2026-12-21T10:00:00.000Z' })],
  ])('STORY-090 %s is not used and is marked for deletion', (_name, raw) => {
    expect(parse(raw)).toEqual({ item: null, discard: true });
  });
  it('STORY-090 nothing stored is nothing to delete', () => expect(parse(null)).toEqual({ item: null, discard: false }));
});

describe('STORY-090 sending the queued acknowledgement', () => {
  const run = (raw: string | null, call: (v: string) => Promise<boolean>, o: { accountId?: string; currentVersion?: string } = {}) => {
    const removed = vi.fn();
    const spy = vi.fn(call);
    const p = flushQueued({ read: () => raw, remove: removed, accountId: o.accountId ?? A, currentVersion: o.currentVersion ?? CUR, call: spy });
    return { p, removed, spy };
  };
  it('STORY-090 an item is sent as the version only, never the time, and removed when the server answers true', async () => {
    const r = run(queueAck(null, item()), async () => true);
    expect(await r.p).toBe('sent');
    expect(r.spy).toHaveBeenCalledTimes(1);
    expect(r.spy.mock.calls[0]).toEqual([CUR]);
    expect(r.removed).toHaveBeenCalledTimes(1);
  });
  it('STORY-090 the server answering false (already recorded) also removes it', async () => {
    const r = run(queueAck(null, item()), async () => false);
    expect(await r.p).toBe('sent');
    expect(r.removed).toHaveBeenCalledTimes(1);
  });
  it('STORY-090 a failed send (no network, a server error) keeps the item for the next try, and removes nothing', async () => {
    const r = run(queueAck(null, item()), async () => { throw new Error('offline'); });
    expect(await r.p).toBe('kept');
    expect(r.removed).not.toHaveBeenCalled();
  });
  it('STORY-090 the wording changed meanwhile (disclaimer_version): the item is removed and the answer says the step must show again', async () => {
    const r = run(queueAck(null, item()), async () => { throw Object.assign(new Error('x'), { code: 'disclaimer_version' }); });
    expect(await r.p).toBe('refused');
    expect(r.removed).toHaveBeenCalledTimes(1);
  });
  it('STORY-090 nothing queued: nothing is sent', async () => {
    const r = run(null, async () => true);
    expect(await r.p).toBe('none');
    expect(r.spy).not.toHaveBeenCalled();
    expect(r.removed).not.toHaveBeenCalled();
  });
  it('STORY-090 an item of another account is never sent while this account is signed in; it is deleted', async () => {
    const r = run(queueAck(null, item({ accountId: 'acct-b' })), async () => true);
    expect(await r.p).toBe('none');
    expect(r.spy).not.toHaveBeenCalled();
    expect(r.removed).toHaveBeenCalledTimes(1);
  });
  it('STORY-090 an item for an older wording is never sent; it is deleted', async () => {
    const r = run(queueAck(null, item({ textVersion: 'disclaimer-aaaaaaa1' })), async () => true);
    expect(await r.p).toBe('none');
    expect(r.spy).not.toHaveBeenCalled();
    expect(r.removed).toHaveBeenCalledTimes(1);
  });
});
