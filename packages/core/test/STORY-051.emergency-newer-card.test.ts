// STORY-051 (security low on bc0b6957): a draft kept on a device must not write over a card that was changed since the draft began. The server decides, by the card's updated_at. Synthetic data only.
import { beforeEach, describe, expect, it } from 'vitest';
import { clearEmergencyDrafts, createFamilyApi, emergencyDrafts as d, emptyCard, mergeCard, saveDraftCard, type EmergencyCardInput } from '../src/index.ts';

const card = (x: string): EmergencyCardInput => ({ ...emptyCard(), allergies: [x] });
const row = (x: string, updated_at: string) => ({ blood_group: null as string | null, allergies: [x], conditions: [], medicines: [], contact_name: null, contact_relationship: null, contact_phone: null, contact_told_at: null, updated_at });
const T1 = '2026-12-01T10:00:00.123456+00:00';
const T2 = '2026-12-02T10:00:00.000001+00:00';
const T3 = '2026-12-03T10:00:00.000001+00:00';

/** A stand-in for PostgREST: one card at most; `writable` false is the row policy, which hides the row from an update and refuses an insert. */
function server(start: ReturnType<typeof row> | null, writable = true) {
  const s = { card: start, calls: [] as string[], lose: false, deaf: false };
  const fetchFn = (async (url: string, init: RequestInit) => {
    const u = new URL(url); const method = init.method ?? 'GET';
    s.calls.push(`${method} ${u.search}`);
    const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
    if (method === 'GET') { if (s.deaf && u.searchParams.get('select') !== 'updated_at') throw new TypeError('lost'); return json(200, s.card ? [s.card] : []); }
    const body = JSON.parse(String(init.body)) as ReturnType<typeof row>;
    if (method === 'POST') {
      if (!writable) return json(403, { code: '42501' });
      if (s.card) return json(409, { code: '23505' });
      s.card = { ...body, updated_at: T3 };
      if (s.lose) throw new TypeError('lost');
      return new Response(null, { status: 201 });
    }
    const since = u.searchParams.get('updated_at');
    const hit = writable && !!s.card && (since === null || since === `eq.${s.card.updated_at}`);
    if (hit) s.card = { ...body, updated_at: T3 };
    if (s.lose) throw new TypeError('lost');
    return since === null ? new Response(null, { status: 204 }) : json(200, hit ? [{ profile_id: 'p' }] : []);
  }) as typeof fetch;
  const api = createFamilyApi({ url: 'https://x.invalid', publishableKey: 'k', fetchFn });
  return Object.assign(s, { save: (x: string, since: string | null, base: EmergencyCardInput | null) => saveDraftCard(api, 't', 'p', card(x), { since, base }) });
}

describe('STORY-051 a save names the card it started from', () => {
  it('STORY-051 unchanged since: one conditional update', async () => {
    const s = server(row('Old', T1));
    expect((await s.save('Mine', T1, card('Old'))).ok).toBe(true);
    expect(s.calls).toHaveLength(1);
    expect(decodeURIComponent(s.calls[0]!)).toContain(`updated_at=eq.${T1}`);
    expect(s.card!.allergies).toEqual(['Mine']);
  });
  it('STORY-051 changed since: nothing is written, and the newer card comes back with its version', async () => {
    const s = server(row('Theirs', T2));
    expect(await s.save('Mine', T1, card('Old'))).toEqual({ ok: false, code: 'changed', newer: { card: card('Theirs'), since: T2 } });
    expect(s.card!.allergies).toEqual(['Theirs']);
  });
  it('STORY-051 a new time with the same content is no change: it is saved on the new version', async () => {
    const s = server(row('Old', T2));
    expect((await s.save('Mine', T1, card('Old'))).ok).toBe(true);
    expect(s.card!.allergies).toEqual(['Mine']);
  });
  it('STORY-051 begun with no card: an insert, and a card made meanwhile is not replaced', async () => {
    expect((await server(null).save('Mine', null, null)).ok).toBe(true);
    const s = server(row('Theirs', T2));
    expect(await s.save('Mine', null, null)).toMatchObject({ ok: false, code: 'changed' });
    expect(s.card!.allergies).toEqual(['Theirs']);
  });
  it('STORY-051 no row updated and the card is as it was: the right to write is gone, not a change', async () => {
    expect(await server(row('Old', T1), false).save('Mine', T1, card('Old'))).toEqual({ ok: false, code: 'not_allowed' });
  });
  it('STORY-051 the newer card already says what was typed: saved, nothing written', async () => {
    const s = server(row('Mine', T2));
    expect((await s.save('Mine', T1, card('Old'))).ok).toBe(true);
    expect(s.card!.updated_at).toBe(T2);
  });
  it('STORY-051 the answer of a conditional update is lost: read back and saved', async () => {
    const s = server(row('Old', T1)); s.lose = true;
    expect((await s.save('Mine', T1, card('Old'))).ok).toBe(true);
  });
  it('STORY-051 changed, and the newer card cannot be read: nothing is claimed', async () => {
    const s = server(row('Theirs', T2)); s.deaf = true;
    expect(await s.save('Mine', T1, card('Old'))).toEqual({ ok: false, code: 'unread' });
    expect(s.card!.allergies).toEqual(['Theirs']);
  });
});

describe('STORY-051 a kept draft knows which card it began from', () => {
  beforeEach(() => clearEmergencyDrafts());
  const entry = () => d.get('me:a')!;
  const keep = (from: EmergencyCardInput | null, since: string | null, draft: string) => { d.open('me:a', from, since); d.update('me:a', { draft: card(draft), on: false }); };
  it('STORY-051 typed, left, reopened on a changed card: the draft stays, with the newer card to choose against', () => {
    keep(card('Old'), T1, 'Mine');
    d.open('me:a', card('Theirs'), T2);
    expect(entry()).toMatchObject({ draft: card('Mine'), since: T2, newer: { card: card('Theirs'), since: T2, conflicts: ['allergies'] } });
    d.open('me:a', card('Third'), T3);
    expect(entry().newer).toEqual({ card: card('Third'), since: T3, conflicts: ['allergies'] });
    // a screen still holding the old card says nothing about the newer one
    d.open('me:a', card('Old'), T1);
    expect(entry()).toMatchObject({ draft: card('Mine'), since: T3, newer: { card: card('Third'), since: T3 } });
  });
  it('STORY-051 text typed but not yet added counts as typed', () => {
    d.open('me:a', card('Old'), T1);
    d.update('me:a', { typing: { allergies: 'half', conditions: '', medicines: '' }, on: false });
    d.open('me:a', card('Theirs'), T2);
    expect(entry().newer).toBeDefined();
  });
  it('STORY-051 no notice: nothing typed, or a new time with the same content', () => {
    d.open('me:a', card('Old'), T1);
    d.open('me:a', card('Theirs'), T2);
    expect([entry().since, entry().newer]).toEqual([T2, undefined]);
    keep(card('Theirs'), T2, 'Mine');
    d.open('me:a', card('Theirs'), T3);
    expect([entry().since, entry().newer, entry().draft]).toEqual([T3, undefined, card('Mine')]);
  });
  it('STORY-051 the newer card already says what was typed: the draft goes quietly', () => {
    keep(card('Old'), T1, 'Mine');
    d.open('me:a', card('Mine'), T2);
    expect([entry().draft, entry().since, entry().newer]).toEqual([undefined, T2, undefined]);
  });
  it('STORY-051 a card made while a draft for a new one was kept counts as changed', () => {
    keep(null, null, 'Mine');
    d.open('me:a', card('Theirs'), T2);
    expect(entry().newer).toEqual({ card: card('Theirs'), since: T2, conflicts: ['allergies'] });
  });
});

const full = (o: Partial<EmergencyCardInput> = {}): EmergencyCardInput => ({ bloodGroup: 'O+', allergies: ['Old allergy'], conditions: ['Old condition'], medicines: ['Old medicine'], contact: { name: 'Ravi', relationship: 'son', phone: '5550100', told: true }, ...o });
const newPhone = { name: 'Ravi', relationship: 'son', phone: '5550199', told: true };

describe('STORY-051 only what the person changed is saved over a newer card', () => {
  it('STORY-051 untouched fields take the newer values; changed fields stay; nothing both changed', () => {
    const r = mergeCard(full(), full({ medicines: ['Mine'] }), full({ allergies: [], contact: newPhone }));
    expect(r.card).toEqual(full({ medicines: ['Mine'], allergies: [], contact: newPhone }));
    expect(r.conflicts).toEqual([]);
  });
  it('STORY-051 a field both changed keeps the person\'s value and is named; the same change by both is not', () => {
    const r = mergeCard(full(), full({ allergies: ['Mine'], bloodGroup: 'A+', contact: { ...newPhone, phone: '5550111' } }), full({ allergies: ['Theirs'], bloodGroup: 'A+', contact: newPhone }));
    expect(r.card.allergies).toEqual(['Mine']);
    expect(r.card.contact.phone).toBe('5550111');
    expect(r.conflicts).toEqual(['allergies', 'contact']);
  });
  it('STORY-051 the contact is one: a new name of mine never gets the other change\'s phone', () => {
    const r = mergeCard(full(), full({ contact: { name: 'Asha', relationship: 'daughter', phone: '5550100', told: true } }), full({ contact: newPhone }));
    expect(r.card.contact).toEqual({ name: 'Asha', relationship: 'daughter', phone: '5550100', told: true });
    expect(r.conflicts).toEqual(['contact']);
  });

  describe('in the kept draft', () => {
    beforeEach(() => clearEmergencyDrafts());
    const entry = () => d.get('me:a')!;
    const keep = (mine: EmergencyCardInput) => { d.open('me:a', full(), T1); d.update('me:a', { draft: mine, on: false }); };
    it('STORY-051 on reopen the draft takes the newer values where the person changed nothing, and begins at the newer version', () => {
      keep(full({ medicines: ['Mine'] }));
      d.open('me:a', full({ contact: newPhone }), T2);
      expect(entry()).toMatchObject({ draft: full({ medicines: ['Mine'], contact: newPhone }), since: T2, base: full({ contact: newPhone }), newer: { conflicts: [] } });
    });
    it('STORY-051 found by Save: the same, and a third change is merged on top, keeping what is still in conflict', () => {
      keep(full({ allergies: ['Mine'] }));
      d.update('me:a', { on: true, status: 'saving' });
      d.moved('me:a', { card: full({ allergies: ['Theirs'] }), since: T2 }, entry().opened);
      expect(entry()).toMatchObject({ draft: full({ allergies: ['Mine'] }), since: T2, status: 'idle', newer: { conflicts: ['allergies'] } });
      d.moved('me:a', { card: full({ allergies: ['Theirs'], conditions: ['Third'] }), since: T3 }, entry().opened);
      expect(entry()).toMatchObject({ draft: full({ allergies: ['Mine'], conditions: ['Third'] }), since: T3, newer: { conflicts: ['allergies'] } });
    });
    it('STORY-051 only text not yet added: the form shows the newer card', () => {
      d.open('me:a', full(), T1);
      d.update('me:a', { typing: { allergies: 'half', conditions: '', medicines: '' } });
      d.moved('me:a', { card: full({ allergies: ['Theirs'] }), since: T2 }, entry().opened);
      expect(entry()).toMatchObject({ draft: undefined, from: full({ allergies: ['Theirs'] }), newer: { conflicts: [] } });
    });
  });
});
