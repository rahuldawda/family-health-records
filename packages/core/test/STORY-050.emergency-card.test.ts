// STORY-050 AC1, AC5, AC6 and compliance docs/compliance/EMERGENCY_CONTACT.md (S5-B2): the emergency card as data. Module under test: packages/core/src/insights/emergency-card.ts
//   BLOOD_GROUPS: readonly ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown']      NOT_RECORDED_FIELDS: the seven fields the screens fill with "Not recorded" when empty
//   CONTACT_LABEL = 'Emergency contact (not a user of this app)'      the label of the contact, on screen and in the export
//   type EmergencyCardInput = { bloodGroup: BloodGroup | null; allergies: string[]; conditions: string[]; medicines: string[]; contact: { name: string; relationship: string; phone: string; told: boolean } }
//   emptyCard(): EmergencyCardInput                      every field empty (null, [], '', told false)
//   validateEmergencyCard(input: unknown): { ok: true; value } | { ok: false; errors: { bloodGroup?: 'blood_group_invalid'; phone?: 'phone_invalid'; contact?: 'contact_told_required' } }
//       trims every text, drops empty list items, keeps the order, never guesses. A blood group outside the fixed list is rejected (AC5). An empty phone is fine; a phone with no digit or with a letter is not.
//       A contact (any of name, relationship, phone) needs the tick "I have told them" (`told`); "Skip for now" saves the card with no contact (compliance 1).
//   cardToRow(value, { now, toldAt? }): EmergencyCardRow and rowToCard(row): EmergencyCardInput     columns blood_group, allergies, conditions, medicines, contact_name, contact_relationship, contact_phone, contact_told_at
//       contact_told_at = (told ? toldAt ?? now.toISOString() : null); null for an empty text. rowToCard: told = contact_told_at is a string.
//   saveEmergencyCard(port, profileId, input, o?): Promise<{ ok: true; card } | { ok: false; code: 'validation' | 'offline' | 'not_allowed' | 'failed'; errors? }>   ONE upsert call (nothing half-saved), none when invalid
//   loadEmergencyCard(port, profileId): Promise<EmergencyCardInput | null>      null when there is no card; an error is thrown, never read as "no card"
//       port = { get(profileId) -> { data, error }, upsert(profileId, row) -> { error: null | { code } } }; a thrown TypeError is offline
// Synthetic people only. Contract: docs/testing/s5/S5-B2.md.
import { describe, expect, it, vi } from 'vitest';
import { BLOOD_GROUPS, CONTACT_LABEL, NOT_RECORDED_FIELDS, cardToRow, emptyCard, loadEmergencyCard, rowToCard, saveEmergencyCard, validateEmergencyCard } from '../src/insights/emergency-card.ts';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const full = () => ({ bloodGroup: 'B+', allergies: ['Penicillin', 'Peanuts'], conditions: ['Type 2 diabetes'], medicines: ['Metformin 500 mg morning'], contact: { name: 'Asha Synthetic', relationship: 'Daughter', phone: '+91 98765 43210', told: true } });
const valid = (x: unknown) => { const v = validateEmergencyCard(x); if (!v.ok) throw new Error('invalid'); return v.value; };
const withContact = (c: Record<string, unknown>) => ({ ...full(), contact: { ...full().contact, ...c } });

describe('STORY-050 AC5 the blood group is one of the fixed list', () => {
  it('STORY-050 AC5 the list is exactly A+, A-, B+, B-, AB+, AB-, O+, O- and Unknown, in that order', () => {
    expect([...BLOOD_GROUPS]).toEqual(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown']);
  });
  it.each(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'])('STORY-050 AC5 %s is accepted', (g) => {
    expect(validateEmergencyCard({ ...full(), bloodGroup: g })).toMatchObject({ ok: true, value: { bloodGroup: g } });
  });
  it.each(['C+', 'a+', 'o-', 'AB', 'O', 'O +', ' O+', 'Positive', 'unknown', 'A+;', 'A\u2212', 0, true, {}, []])('STORY-050 AC5 %j is rejected', (g) => {
    expect(validateEmergencyCard({ ...full(), bloodGroup: g })).toEqual({ ok: false, errors: { bloodGroup: 'blood_group_invalid' } });
  });
  it('STORY-050 AC5 an empty choice, null and undefined mean not chosen: saved as null, never guessed (not "Unknown")', () => {
    for (const g of ['', null, undefined]) expect(validateEmergencyCard({ ...full(), bloodGroup: g })).toMatchObject({ ok: true, value: { bloodGroup: null } });
  });
});

describe('STORY-050 AC6 all fields empty is a valid card, and nothing is invented', () => {
  it('STORY-050 AC6 the empty card validates as itself, and the seven fields that show "Not recorded" are named', () => {
    expect(emptyCard()).toEqual({ bloodGroup: null, allergies: [], conditions: [], medicines: [], contact: { name: '', relationship: '', phone: '', told: false } });
    expect(validateEmergencyCard(emptyCard())).toEqual({ ok: true, value: emptyCard() });
    expect([...NOT_RECORDED_FIELDS]).toEqual(['bloodGroup', 'allergies', 'conditions', 'medicines', 'contactName', 'contactRelationship', 'contactPhone']);
  });
  it('STORY-050 AC6 texts are trimmed, empty and whitespace-only list items are dropped, the order of the rest is kept, a text of spaces is empty', () => {
    const r = validateEmergencyCard({ ...full(), allergies: ['  Penicillin ', '', '   ', 'Peanuts'], conditions: [' '], medicines: [], contact: { name: '  Asha  ', relationship: '   ', phone: '  ', told: true } });
    expect(r).toEqual({ ok: true, value: { bloodGroup: 'B+', allergies: ['Penicillin', 'Peanuts'], conditions: [], medicines: [], contact: { name: 'Asha', relationship: '', phone: '', told: true } } });
  });
  it('STORY-050 AC6 a missing section is the empty one, not an error', () => {
    expect(validateEmergencyCard({ bloodGroup: 'O+' })).toEqual({ ok: true, value: { ...emptyCard(), bloodGroup: 'O+' } });
    expect(validateEmergencyCard({})).toEqual({ ok: true, value: emptyCard() });
  });
  it.each([null, undefined, 'a card', 42, [], true])('STORY-050 AC6 %j is not a card: validation fails without throwing', (x) => {
    expect(() => validateEmergencyCard(x)).not.toThrow();
    expect(validateEmergencyCard(x).ok).toBe(false);
  });
  it('STORY-050 AC6 a list that is not a list of texts is refused, and a text of the wrong type never becomes a value', () => {
    for (const bad of [{ ...full(), allergies: 'Penicillin' }, { ...full(), medicines: [1, 2] }, { ...full(), conditions: [{}] }, withContact({ name: 5 })]) expect(validateEmergencyCard(bad).ok).toBe(false);
  });
});

describe('STORY-050 EC-3 the phone number: "Enter a phone number"', () => {
  it.each(['+91 98765 43210', '98765 43210', '(022) 5555-0100', '+1-555-0100', '112'])('STORY-050 EC-3 %j is a phone number: digits with spaces, plus, minus and brackets', (p) => {
    expect(validateEmergencyCard(withContact({ phone: p }))).toMatchObject({ ok: true });
  });
  it.each(['abc', 'call me', '+', '--', '98765x43210', '12 34 ab', '<script>1</script>', '9876543210; drop'])('STORY-050 EC-3 %j is not: phone_invalid', (p) => {
    expect(validateEmergencyCard(withContact({ phone: p }))).toEqual({ ok: false, errors: { phone: 'phone_invalid' } });
  });
  it('STORY-050 EC-3 all errors are reported together, so the form can show them together', () => {
    expect(validateEmergencyCard({ ...full(), bloodGroup: 'Z', contact: { name: 'A', relationship: '', phone: 'abc', told: false } })).toEqual({ ok: false, errors: { bloodGroup: 'blood_group_invalid', phone: 'phone_invalid', contact: 'contact_told_required' } });
  });
});

describe('STORY-050 compliance 1: one contact, name, relationship and phone only, and the tick "I have told them"', () => {
  it('STORY-050 the label of the contact is "Emergency contact (not a user of this app)"', () => {
    expect(CONTACT_LABEL).toBe('Emergency contact (not a user of this app)');
  });
  it.each([{ name: 'Asha' }, { relationship: 'Daughter' }, { phone: '112' }])('STORY-050 a contact (%j) without the tick is refused: contact_told_required', (c) => {
    expect(validateEmergencyCard({ ...emptyCard(), contact: { name: '', relationship: '', phone: '', told: false, ...c } })).toEqual({ ok: false, errors: { contact: 'contact_told_required' } });
  });
  it('STORY-050 "Skip for now": no contact and no tick saves; a tick with no contact is not a contact (it is dropped to false, not kept)', () => {
    expect(validateEmergencyCard(emptyCard()).ok).toBe(true);
    expect(validateEmergencyCard({ ...emptyCard(), contact: { name: '', relationship: '', phone: '', told: true } })).toEqual({ ok: true, value: emptyCard() });
  });
  it('STORY-050 only the three fields and the tick exist: an email, an address or anything else put in the contact is not kept', () => {
    const r = validateEmergencyCard(withContact({ email: 'a@example.test', address: '1 Road', dob: '1980-01-01' }));
    expect(r.ok).toBe(true); if (r.ok) expect(Object.keys(r.value.contact).sort()).toEqual(['name', 'phone', 'relationship', 'told']);
  });
});

describe('STORY-050 AC1 the card goes to the table and comes back the same', () => {
  const ok = (x: unknown) => { const v = validateEmergencyCard(x); if (!v.ok) throw new Error('invalid'); return v.value; };
  it('STORY-050 AC1 cardToRow and rowToCard are inverse: the values read back are the values saved, arrays in order, the tick as a time', () => {
    const row = cardToRow(ok(full()), { now: NOW });
    expect(row).toEqual({ blood_group: 'B+', allergies: ['Penicillin', 'Peanuts'], conditions: ['Type 2 diabetes'], medicines: ['Metformin 500 mg morning'], contact_name: 'Asha Synthetic', contact_relationship: 'Daughter', contact_phone: '+91 98765 43210', contact_told_at: '2026-12-22T10:00:00.000Z' });
    expect(rowToCard(row)).toEqual(ok(full()));
  });
  it('STORY-050 compliance 1: a tick given earlier keeps its time (toldAt), a card with no tick has contact_told_at null', () => {
    expect(cardToRow(ok(full()), { now: NOW, toldAt: '2026-12-01T09:00:00.000Z' }).contact_told_at).toBe('2026-12-01T09:00:00.000Z');
    expect(cardToRow(ok({ ...full(), contact: { name: '', relationship: '', phone: '', told: false } }), { now: NOW }).contact_told_at).toBeNull();
  });
  it('STORY-050 AC1 an empty text is null in the table and an empty text again on the way back (no "undefined", no "null" text)', () => {
    const empty = { blood_group: null, allergies: [], conditions: [], medicines: [], contact_name: null, contact_relationship: null, contact_phone: null, contact_told_at: null };
    expect(cardToRow(emptyCard(), { now: NOW })).toEqual(empty);
    expect(rowToCard(empty)).toEqual(emptyCard());
  });
  it('STORY-050 AC1 a row with columns missing or of a wrong type reads as the empty parts, never throws, never invents a blood group', () => {
    expect(rowToCard({} as never)).toEqual(emptyCard());
    expect(rowToCard({ blood_group: 'Z+', allergies: 'x', contact_phone: 5, contact_told_at: 7 } as never)).toEqual(emptyCard());
  });
  it('STORY-050 AC1 the row holds no id, no author and no update time: the database sets those', () => {
    expect(Object.keys(cardToRow(emptyCard(), { now: NOW })).sort()).toEqual(['allergies', 'blood_group', 'conditions', 'contact_name', 'contact_phone', 'contact_relationship', 'contact_told_at', 'medicines']);
  });
});

describe('STORY-050 AC1 and the edge cases: saving and loading through the port', () => {
  const port = (o: { upsert?: () => Promise<unknown>; get?: () => Promise<unknown> } = {}) => ({ get: vi.fn(o.get ?? (async () => ({ data: null, error: null }))), upsert: vi.fn(o.upsert ?? (async () => ({ error: null }))) });
  it('STORY-050 AC1 a valid card is ONE upsert for the profile, with the row of the card, and the answer holds the saved card', async () => {
    const p = port(); const r = await saveEmergencyCard(p as never, 'profile-1', full() as never, { now: NOW });
    expect(p.upsert).toHaveBeenCalledTimes(1);
    const [profileId, row] = p.upsert.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(profileId).toBe('profile-1');
    expect(row).toEqual(cardToRow(valid(full()), { now: NOW }));
    expect(r).toMatchObject({ ok: true, card: { bloodGroup: 'B+', contact: { told: true } } });
  });
  it('STORY-050 AC6 an all-empty card is saved too', async () => {
    const p = port(); expect((await saveEmergencyCard(p as never, 'profile-1', emptyCard(), { now: NOW })).ok).toBe(true); expect(p.upsert).toHaveBeenCalledTimes(1);
  });
  it('STORY-050 AC5 an invalid card makes no request at all and says validation with the errors', async () => {
    const p = port(); const r = await saveEmergencyCard(p as never, 'profile-1', { ...full(), bloodGroup: 'Z' } as never, { now: NOW });
    expect(r).toEqual({ ok: false, code: 'validation', errors: { bloodGroup: 'blood_group_invalid' } }); expect(p.upsert).not.toHaveBeenCalled();
  });
  it.each([
    ['a network failure', async () => { throw new TypeError('Failed to fetch'); }, 'offline'],
    ['a refusal of the row policy (42501)', async () => ({ error: { code: '42501' } }), 'not_allowed'],
    ['any other database error', async () => ({ error: { code: '23514' } }), 'failed'],
    ['an answer with nothing in it', async () => undefined, 'failed'],
  ])('STORY-050 edge: %s gives code %s, and the input is returned untouched (the person keeps what they typed), nothing saved twice', async (_n, upsert, code) => {
    const p = port({ upsert }); const input = full(); const copy = JSON.parse(JSON.stringify(input));
    const r = await saveEmergencyCard(p as never, 'profile-1', input as never, { now: NOW });
    expect(r).toEqual({ ok: false, code }); expect(input).toEqual(copy); expect(p.upsert).toHaveBeenCalledTimes(1);
  });
  it('STORY-050 compliance 1: no name, phone or text of the card is in any answer of a failure or in anything thrown', async () => {
    const r = await saveEmergencyCard(port({ upsert: async () => ({ error: { code: '23514', message: 'Asha Synthetic +91 98765 43210 Penicillin' } }) }) as never, 'profile-1', full() as never, { now: NOW });
    expect(JSON.stringify(r)).not.toMatch(/Asha|98765|Penicillin/);
    const bad = await loadEmergencyCard(port({ get: async () => ({ data: null, error: { code: '500', message: 'Asha Synthetic 98765' } }) }) as never, 'p').catch((e: unknown) => e);
    expect(JSON.stringify(bad) + String((bad as Error)?.message ?? '')).not.toMatch(/Asha|98765/);
  });
  it('STORY-050 compliance 1: nothing is logged by the module (no console, whatever happens)', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    await saveEmergencyCard(port({ upsert: async () => { throw new Error('Asha Synthetic'); } }) as never, 'p', full() as never, { now: NOW });
    await loadEmergencyCard(port({ get: async () => { throw new Error('Asha Synthetic'); } }) as never, 'p').catch(() => {});
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
  it('STORY-050 AC4 loading: no card is null; a card is the card of its row; an error is thrown to the caller, never read as "no card yet"', async () => {
    expect(await loadEmergencyCard(port({ get: async () => ({ data: null, error: null }) }) as never, 'p')).toBeNull();
    expect(await loadEmergencyCard(port({ get: async () => ({ data: cardToRow(rowToCard(cardToRow(full() as never, { now: NOW })), { now: NOW }), error: null }) }) as never, 'p')).toEqual(rowToCard(cardToRow(full() as never, { now: NOW })));
    await expect(loadEmergencyCard(port({ get: async () => ({ data: null, error: { code: '500' } }) }) as never, 'p')).rejects.toBeDefined();
  });
});
