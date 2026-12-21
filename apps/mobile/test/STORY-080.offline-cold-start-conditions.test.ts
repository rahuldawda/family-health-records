// STORY-051 and STORY-080 (security conditions a to e of the offline cold start): the lock first, only the saved-copy screens, the local look and own id by account and wiped with the copy, the own card first offline.
import { describe, expect, it, vi } from 'vitest';
import { planEmergencyEntry } from '@fhr/core';
import { offlineBody, recheckVerdict } from '../src/offline/cold-start.ts';
import { createOfflineLocal, LOCAL_NAME } from '../src/offline/offline-local.ts';
import { createOfflineSession } from '../src/offline/offline-session.ts';

const mem = () => { const m = new Map<string, string>(); return { m, get: async (n: string) => m.get(n) ?? null, set: async (n: string, v: string) => { m.set(n, v); }, delete: async (n: string) => { m.delete(n); } }; };

describe('STORY-051 offline cold start (a, b): the lock first, then only Home and the emergency card', () => {
  it('STORY-051 locked: the lock screen whatever the screen; unlocked: the card or Home, never another screen; not in this mode: null', () => {
    for (const screen of ['home', 'emergencyWho', 'settings', 'family', 'more', 'gate']) expect(offlineBody({ offlineOnly: true, locked: true, screen })).toBe('lock');
    expect(offlineBody({ offlineOnly: true, locked: false, screen: 'emergencyWho' })).toBe('emergency');
    for (const screen of ['home', 'settings', 'family', 'more', 'settingsPrivacy', 'activity']) expect(offlineBody({ offlineOnly: true, locked: false, screen })).toBe('home');
    expect(offlineBody({ offlineOnly: false, locked: false, screen: 'settings' })).toBeNull();
  });
});
describe('STORY-080 offline cold start (d, e): the local look and own profile id', () => {
  it('STORY-080 saved by account id, merged, and ignored for another account', async () => {
    const s = mem(); const l = createOfflineLocal(s);
    await l.save('a1', { look: 'calm' }); await l.save('a1', { ownProfileId: 'p-own' });
    expect(await l.load('a1')).toEqual({ look: 'calm', ownProfileId: 'p-own' }); expect(await l.load('a2')).toEqual({ look: null, ownProfileId: null });
    await l.save('a2', { look: 'standard' }); expect(await l.load('a1')).toEqual({ look: null, ownProfileId: null }); expect(await l.load('a2')).toEqual({ look: 'standard', ownProfileId: null });
  });
  it('STORY-080 only the look word and an id are kept: no name, and a damaged or odd entry reads as nothing', async () => {
    const s = mem(); const l = createOfflineLocal(s); await l.save('a1', { look: 'calm', ownProfileId: 'p-own' });
    expect(s.m.get(LOCAL_NAME)).toBe(JSON.stringify({ a: 'a1', m: 'calm', o: 'p-own' }));
    for (const bad of ['{', 'null', '[]', JSON.stringify({ a: 'a1', m: 'neon', o: '../x' })]) { s.m.set(LOCAL_NAME, bad); expect(await l.load('a1')).toEqual({ look: null, ownProfileId: null }); }
  });
  it('STORY-080 every way out of the account (session.end) clears it with the copy, before next(), even when the store wipe fails', async () => {
    const s = mem(); const l = createOfflineLocal(s); await l.save('a1', { look: 'calm' });
    const order: string[] = [];
    const store = { open: vi.fn(), remove: vi.fn(), wipe: vi.fn(async () => { order.push('wipe'); throw new Error('x'); }) };
    await createOfflineSession({ store: store as never, local: { clear: async () => { order.push('local'); await l.clear(); } } }).end('sign_out', () => { order.push('next'); });
    expect(order).toEqual(['wipe', 'local', 'next']); expect(s.m.has(LOCAL_NAME)).toBe(false);
  });
  it('STORY-051 offline, the own card is first with "(you)" when the own id is known, and the plan names no one else', () => {
    const people = [{ id: 'p-meena', name: 'Meena Synthetic', age: 38 }, { id: 'p-asha', name: 'Asha Synthetic', age: 72 }];
    const r = planEmergencyEntry({ platform: 'android', online: false, ownProfileId: 'p-asha', managedIds: ['p-meena', 'p-asha'], people, familyKnown: false });
    expect(r).toMatchObject({ kind: 'list', othersOnline: true }); expect((r as { rows: { profileId: string; isYou: boolean }[] }).rows.map((x) => [x.profileId, x.isYou])).toEqual([['p-asha', true], ['p-meena', false]]);
  });
});

describe('STORY-080 offline cold start (c): the checks made again on reconnect', () => {
  it('STORY-080 a definite no (deletion requested or locked, About you not done) is negative: wipe and sign out', () => {
    for (const state of ['cancellable', 'locked']) expect(recheckVerdict({ status: { state } as never, about: { confirmed: true } })).toBe('negative');
    expect(recheckVerdict({ status: { state: 'none' } as never, about: { confirmed: false } })).toBe('negative');
  });
  it('STORY-080 an error or no answer is unknown: the copy stays and the checks are asked again, nothing is wiped', () => {
    expect(recheckVerdict({ status: null, about: null })).toBe('unknown'); expect(recheckVerdict({ status: undefined, about: { confirmed: true } })).toBe('unknown');
    expect(recheckVerdict({ status: { state: 'none' } as never, about: null })).toBe('unknown');
  });
  it('STORY-080 both checks fine is pass', () => { expect(recheckVerdict({ status: { state: 'none' } as never, about: { confirmed: true } })).toBe('pass'); });
});
