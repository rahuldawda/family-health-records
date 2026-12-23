// STORY-051: the emergency card, About you and the person choice with no answer: read again, and say only what the read shows.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, WRITE_TIMEOUT_MS } from '../src/api-fetch.ts';
import { createFamilyApi, type FamilyApi } from '../src/family-api.ts';
import { cardToRow, validateEmergencyCard, type EmergencyCardPort, type EmergencyCardRow } from '../src/insights/emergency-card.ts';
import { createPersonChoice, personChoicePort } from '../src/person-choice.ts';
import { saveAboutReadBack, saveCardReadBack } from '../src/write-outcome.ts';

const CARD = { bloodGroup: 'O+' as const, allergies: ['Penicillin'], conditions: [], medicines: [], contact: { name: '', relationship: '', phone: '', told: false } };
const row = (o: Partial<EmergencyCardRow> = {}): EmergencyCardRow => {
  const v = validateEmergencyCard(CARD);
  if (!v.ok) throw new Error('bad test card');
  return { ...cardToRow(v.value, { now: new Date() }), ...o };
};
const offline = () => { throw new TypeError('timed out'); };
const port = (get: EmergencyCardPort['get']): EmergencyCardPort => ({ get, upsert: async () => offline() });

describe('STORY-051 saving an emergency card with no answer', () => {
  it('STORY-051 is saved when the card reads back as sent', async () => {
    expect(await saveCardReadBack(port(async () => ({ data: row(), error: null })), 'p', CARD)).toMatchObject({ ok: true });
  });
  it.each([['no card', null], ['the older card', row({ blood_group: 'A+' })]])('STORY-051 is not saved when the read shows %s', async (_n, data) => {
    expect(await saveCardReadBack(port(async () => ({ data, error: null })), 'p', CARD)).toEqual({ ok: false, code: 'offline' });
  });
  it('STORY-051 says nothing when the card cannot be read', async () => {
    expect(await saveCardReadBack(port(async () => offline()), 'p', CARD)).toEqual({ ok: false, code: 'unread' });
  });
});

describe('STORY-051 About you with no answer', () => {
  const NONE = { ok: false as const, status: 0, code: 'offline' };
  const run = (get: FamilyApi['getAboutYou']) => saveAboutReadBack({ saveAboutYou: async () => NONE, getAboutYou: get }, 't', { full_name: 'x', date_of_birth: '1950-01-01' });
  const about = (confirmed: boolean) => async () => ({ ok: true as const, about: { fullName: 'x', dateOfBirth: '1950-01-01', confirmed } });
  it('STORY-051 is saved when it reads as confirmed', async () => { expect(await run(about(true))).toEqual({ ok: true, status: 'saved' }); });
  it('STORY-051 is not saved when it reads as not confirmed', async () => { expect(await run(about(false))).toEqual(NONE); });
  it('STORY-051 says nothing when it cannot be read', async () => { expect(await run(async () => NONE)).toMatchObject({ code: 'unread' }); });
  // A lost "under 18" answer: the server has already deleted the account, and "Try again" can never work (STORY-100.about-deleted, the local stack answers 401).
  it.each([401, 404])('STORY-051 says the account is gone when the read-back answers %s', async (status) => {
    expect(await run(async () => ({ ok: false, status, code: 'unauthorized' }))).toMatchObject({ ok: false, code: 'gone' });
  });
  it('STORY-051 says the account is gone when a later press answers 401', async () => {
    const r = await saveAboutReadBack({ saveAboutYou: async () => ({ ok: false, status: 401, code: 'unauthorized' }), getAboutYou: about(false) }, 't', { full_name: 'x', date_of_birth: '1950-01-01' });
    expect(r).toMatchObject({ ok: false, code: 'gone' });
  });
  it.each([401, 404])('STORY-051 with a date under 18 and a %s the answer is the under-18 refusal', async (status) => {
    const r = await saveAboutReadBack({ saveAboutYou: async () => NONE, getAboutYou: async () => ({ ok: false, status, code: 'unauthorized' }) }, 't', { full_name: 'x', date_of_birth: `${new Date().getFullYear() - 10}-01-01` });
    expect(r).toEqual({ ok: true, status: 'under_18' });
  });
  // security LA1: an expired token that could not be refreshed is '' on the phone; the server would answer 401, which must not read as "the account is gone"
  it.each(['1950-01-01', `${new Date().getFullYear() - 10}-01-01`])('STORY-051 with no token nothing is sent and it counts as offline (date %s)', async (dob) => {
    const send = vi.fn(async () => ({ ok: false as const, status: 401, code: 'unauthorized' }));
    const get = vi.fn(send);
    expect(await saveAboutReadBack({ saveAboutYou: send, getAboutYou: get as never }, '', { full_name: 'x', date_of_birth: dob })).toEqual({ ok: false, status: 0, code: 'offline' });
    expect(send).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });
  it.each([500, 503])('STORY-051 a read-back that answers %s says nothing', async (status) => {
    expect(await run(async () => ({ ok: false, status, code: 'failed' }))).toMatchObject({ code: 'unread' });
  });
});

describe('STORY-051 the person choice with no answer', () => {
  const TOKEN = `x.${btoa(JSON.stringify({ sub: 'me' }))}.x`;
  async function pick(after: { person: string | null; reports: string | null; reportsEveryone: boolean } | null, how: 'person' | 'everyone') {
    let reads = 0;
    const api = {
      loadFamilyRows: async () => null,
      readPersonChoice: async () => (++reads > 0 ? after : null),
      setPersonChoice: async () => 'offline' as const,
      setReportsEveryone: async () => 'offline' as const,
    } as unknown as FamilyApi;
    const real = personChoicePort(api, async () => TOKEN);
    const c = createPersonChoice({ ...real, readPeople: async () => [{ id: 'a', name: 'A', age: 70, isYou: true }], readChoice: async () => ({ person: null, reports: null, reportsEveryone: false }) });
    await c.load();
    await (how === 'person' ? c.pick('a') : c.pickEveryone());
    return c.state().unsure ? 'unsure' : c.state().notSaved;
  }
  it('STORY-051 says nothing when the choice reads back as sent', async () => {
    expect(await pick({ person: 'a', reports: 'a', reportsEveryone: false }, 'person')).toBe(false);
    expect(await pick({ person: null, reports: null, reportsEveryone: true }, 'everyone')).toBe(false);
  });
  it('STORY-051 says "not saved" when the choice reads otherwise', async () => {
    expect(await pick({ person: null, reports: null, reportsEveryone: false }, 'person')).toBe(true);
    expect(await pick({ person: null, reports: null, reportsEveryone: false }, 'everyone')).toBe(true);
  });
  it('STORY-051 says only that the app may not remember it when the choice cannot be read', async () => {
    expect(await pick(null, 'person')).toBe('unsure');
    expect(await pick(null, 'everyone')).toBe('unsure');
  });
});

describe('STORY-051 these writes end at their limit', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const silent = (() => new Promise<Response>(() => {})) as unknown as typeof fetch;
  it.each([
    ['POST', '/functions/v1/save-about-you'], ['POST', '/rest/v1/rpc/set_my_person_choice'], ['POST', '/rest/v1/rpc/set_my_reports_everyone'],
    ['POST', '/rest/v1/emergency_cards'], ['PATCH', '/rest/v1/emergency_cards?profile_id=eq.p'],
  ])('STORY-051 %s %s', async (method, path) => {
    let over = false;
    const got = apiFetch({ fetchFn: silent })(`https://x.test${path}`, { method }).catch(() => { over = true; });
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS - 1);
    expect(over).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await got;
    expect(over).toBe(true);
  });
  it('STORY-051 a choice with no answer is "offline", not a server refusal', async () => {
    const api = createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: silent });
    const got = Promise.all([api.setPersonChoice('t', null), api.setReportsEveryone('t', true)]);
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS);
    expect(await got).toEqual(['offline', 'offline']);
  });
});
