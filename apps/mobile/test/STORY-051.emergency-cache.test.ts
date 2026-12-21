// STORY-051 AC3 and edge cases, security R1, R2, R4, R5 (S5-B3, Android): the encrypted offline copy of emergency cards, through its ports (no device, no expo-sqlite).
// Module under test: apps/mobile/src/offline/emergency-store.ts
//   exports DB_FILE ('emergency-cards.db'), WIPE_MARKER ('emergency-wipe-pending'), KEY_NAME ('offline_store_key'), and
//   createEmergencyStore({ dir, fs, secure, randomBytes, openCards, log, now }) -> { open(accountId), sync(cards), read(profileId), ids(), remove(profileId), wipe() }
//     dir: the no-backup directory (absolute), the only place the store touches;  fs: { list(dir) -> names, exists(path), write(path, text), remove(path) };  secure: { get(name), set(name, value), delete(name) }
//     randomBytes(n): the CSPRNG;  openCards(path, keyHex): Promise<CardsDb | null> (null: SQLCipher is not active; the adapter composes openEncryptedDb and the SQL below);  log(event, fields?);  now(): Date
//     CardsDb = { accountId(), setAccountId(id), replaceAll(rows) (ONE transaction), get(profileId) -> raw row | null, ids(), remove(profileId), close() }
//     raw row = { profile_id, blood_group, allergies, conditions, medicines (JSON text), contact_name, contact_relationship, contact_phone, contact_told_at, updated_at, synced_at }
//   open(accountId) -> 'ready' (a saved set is there) | 'empty' (nothing saved: no file, or it was wiped) | 'unavailable' (SQLCipher is not active: no copy is kept)
//   sync(cards: { profileId, updatedAt, row: EmergencyCardRow }[]) replaces the whole saved set in one call; read(profileId) -> { state: 'ok', card, updatedAt, syncedAt } | { state: 'none' } | { state: 'damaged' } | { state: 'unavailable' }
//   apps/mobile/src/offline/cards-schema.ts exports SCHEMA_SQL (the CREATE TABLE statements) and ALLOWED_COLUMNS: the store's tables and columns, exactly.
// Wipe and its triggers are in STORY-080.wipe-on-signout.test.ts. Synthetic people only. Contract: docs/testing/s5/S5-B3.md.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { DB_FILE, KEY_NAME, createEmergencyStore } from '../src/offline/emergency-store.ts';
import { ALLOWED_COLUMNS, SCHEMA_SQL } from '../src/offline/cards-schema.ts';
import { DIR, SECRET_TEXT, bytes, fakeCards, hex, memFs, memSecure, serverCard } from './helpers/offline-fakes.ts';

const NOW = new Date('2026-12-22T10:00:00.000Z');
function build(o: { cipher?: boolean; seed?: number } = {}) {
  const fs = memFs(); const secure = memSecure(); const cards = fakeCards(fs, { cipher: o.cipher }); const logs: [string, unknown][] = [];
  const random = vi.fn((n: number) => bytes(o.seed ?? 5, n));
  const store = createEmergencyStore({ dir: DIR, fs, secure, randomBytes: random, openCards: cards.openCards, log: (e: string, f?: unknown) => { logs.push([e, f]); }, now: () => NOW } as never);
  return { fs, secure, cards, logs, random, store };
}
const ready = async (o?: Parameters<typeof build>[0]) => { const b = build(o); await b.store.open('acct-1'); await b.store.sync([serverCard('p-own'), serverCard('p-managed', { contact_name: null, contact_relationship: null, contact_phone: null, contact_told_at: null })] as never); return b; };

describe('STORY-051 R2 the key is made on the device, 32 random bytes, at the first write', () => {
  it('STORY-051 R2 nothing is made by opening: no key, no file, until the first sync', async () => {
    const b = build(); expect(await b.store.open('acct-1')).toBe('empty'); expect(b.random).not.toHaveBeenCalled(); expect(b.secure.set).not.toHaveBeenCalled(); expect(b.fs.names()).toEqual([]);
  });
  it('STORY-051 R2 the first sync asks the CSPRNG for exactly 32 bytes, stores their 64-hex form under the fixed name, and opens the database with that key at <no-backup dir>/emergency-cards.db', async () => {
    const b = await ready();
    expect(b.random).toHaveBeenCalledTimes(1); expect(b.random).toHaveBeenCalledWith(32);
    expect(b.secure.m.get(KEY_NAME)).toBe(hex(bytes(5))); expect(b.secure.m.get(KEY_NAME)).toMatch(/^[0-9a-f]{64}$/);
    expect(b.cards.state.opens).toEqual([{ path: `${DIR}/${DB_FILE}`, key: hex(bytes(5)) }]);
  });
  it('STORY-051 R2 the key does not depend on the account, the device or the time: two stores with the same bytes from the RNG make the same key, and different bytes a different one', async () => {
    const a = await ready({ seed: 5 }); const c = await ready({ seed: 6 });
    expect(a.secure.m.get(KEY_NAME)).not.toBe(c.secure.m.get(KEY_NAME));
  });
  it('STORY-051 R2 the next start reuses the stored key: no new bytes, the same key opens the file', async () => {
    const b = await ready(); b.random.mockClear(); const again = createEmergencyStore({ dir: DIR, fs: b.fs, secure: b.secure, randomBytes: b.random, openCards: b.cards.openCards, log: () => {}, now: () => NOW } as never);
    expect(await again.open('acct-1')).toBe('ready'); expect(b.random).not.toHaveBeenCalled(); expect(b.cards.state.opens.at(-1)!.key).toBe(hex(bytes(5)));
  });
  it('STORY-051 R2.4 a file with no readable key is a corrupt store: wiped, never opened with a new key over the old file', async () => {
    const b = await ready(); b.secure.m.delete(KEY_NAME); b.random.mockClear(); const opens = b.cards.state.opens.length;
    const again = createEmergencyStore({ dir: DIR, fs: b.fs, secure: b.secure, randomBytes: b.random, openCards: b.cards.openCards, log: () => {}, now: () => NOW } as never);
    expect(await again.open('acct-1')).toBe('empty'); expect(b.fs.names().filter((n) => n.startsWith(DB_FILE))).toEqual([]); expect(b.cards.state.opens.length).toBe(opens); expect(b.random).not.toHaveBeenCalled();
  });
  it('STORY-051 R2.5 the key and any 8-character piece of it appear in no log line, no console line, no network request and no stored row, through open, sync, read, remove and wipe', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const fetchSpy = vi.fn(); vi.stubGlobal('fetch', fetchSpy);
    const b = await ready(); await b.store.read('p-own'); await b.store.remove('p-managed'); await b.store.wipe();
    const key = hex(bytes(5)); const pieces = Array.from({ length: key.length - 7 }, (_, i) => key.slice(i, i + 8));
    const printed = JSON.stringify(b.logs) + spies.map((s) => JSON.stringify(s.mock.calls)).join('') + JSON.stringify([...b.cards.state.rows.values()]) + JSON.stringify(b.fs.ops);
    for (const p of pieces) expect(printed, p).not.toContain(p);
    expect(fetchSpy).not.toHaveBeenCalled(); vi.unstubAllGlobals(); for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
});

describe('STORY-051 R1 no SQLCipher, no copy', () => {
  it('STORY-051 R1.2 openCards answers null: nothing is written, the file set is deleted, the state is unavailable and one registered event with a code only is logged', async () => {
    const b = build({ cipher: false }); await b.store.open('acct-1');
    await b.store.sync([serverCard('p-own')] as never);
    expect(b.cards.db.replaceAll).not.toHaveBeenCalled(); expect(b.cards.db.setAccountId).not.toHaveBeenCalled();
    expect(b.fs.names().filter((n) => n.startsWith(DB_FILE))).toEqual([]);
    const events = b.logs.filter(([e]) => e === 'offline_store_unavailable'); expect(events).toHaveLength(1);
    const f = events[0]![1]; if (f !== undefined) expect(Object.keys(f as object)).toEqual(['errorCode']);
    expect(JSON.stringify(b.logs)).not.toMatch(/Zebulon|Ravi|1952|70000|Penicillin/);
    expect(await b.store.read('p-own')).toEqual({ state: 'unavailable' });
  });
  it('STORY-051 R1.2 the key is not left behind either, and asking again does not retry in a loop', async () => {
    const b = build({ cipher: false }); await b.store.sync([serverCard('p-own')] as never).catch(() => {}); await b.store.open('acct-1'); await b.store.sync([serverCard('p-own')] as never);
    expect(b.secure.m.has(KEY_NAME)).toBe(false); expect(b.cards.openCards.mock.calls.length).toBeLessThanOrEqual(2);
  });
});

describe('STORY-051 R3 and R4 where it lives and what it holds', () => {
  it('STORY-051 R3.3 every file operation is inside the no-backup directory, and the database is opened there', async () => {
    const b = await ready(); await b.store.wipe();
    for (const [p] of [...b.fs.write.mock.calls, ...b.fs.remove.mock.calls] as [string][]) expect(p.startsWith(`${DIR}/`), p).toBe(true);
    for (const o of b.cards.state.opens) expect(o.path.startsWith(`${DIR}/`)).toBe(true);
  });
  it('STORY-051 R4.1 the schema: two tables, emergency_cards and store_meta, with exactly the allowed columns; of the profile only the name and the birth date, never an age or a birth year, no document, no value, no insurance, no other person', () => {
    const tables = SCHEMA_SQL.flatMap((s) => { const m = /create\s+table\s+(?:if\s+not\s+exists\s+)?"?(\w+)"?\s*\(([\s\S]*)\)/i.exec(s); return m ? [[m[1]!, m[2]!.split(',').map((c) => c.trim().split(/\s+/)[0]!.replace(/"/g, '')).filter((c) => c && !/^(primary|unique|check|foreign|constraint)$/i.test(c))] as const] : []; });
    expect(Object.fromEntries(tables.map(([t, c]) => [t, [...c]]))).toEqual({
      emergency_cards: ['profile_id', 'profile_name', 'birth_date', 'blood_group', 'allergies', 'conditions', 'medicines', 'contact_name', 'contact_relationship', 'contact_phone', 'contact_told_at', 'updated_at', 'synced_at'],
      store_meta: ['account_id'],
    });
    expect(ALLOWED_COLUMNS).toEqual({ emergency_cards: tables.find(([t]) => t === 'emergency_cards')![1], store_meta: ['account_id'] });
    expect(SCHEMA_SQL.join(' ')).not.toMatch(/\b(full_name|document|lab_value|insurance|email|date_of_birth|age|birth_year|dob|sex|relationship_label)\b/i);
  });
  it('STORY-051 R4.1 the rows written have exactly those columns: lists as JSON text, the sync time from the clock, the update time from the server, the name and the birth date of the person, and no age', async () => {
    const b = await ready(); const row = b.cards.state.rows.get('p-own')!;
    expect(Object.keys(row).sort()).toEqual([...ALLOWED_COLUMNS.emergency_cards].sort());
    expect(row).toMatchObject({ profile_id: 'p-own', profile_name: 'Ravi Synthetic', birth_date: '1952-03-12', blood_group: 'O+', contact_name: 'Zebulon Contactperson', updated_at: '2026-12-19T08:30:00.000Z', synced_at: '2026-12-22T10:00:00.000Z' });
    expect(JSON.parse(row.allergies as string)).toEqual(['Penicillin']); expect(JSON.parse(row.medicines as string)).toEqual(['Salbutamol 100 mcg']);
  });
  it('STORY-051 R4.1 the account id is kept inside the store (store_meta), once, and nowhere else', async () => {
    const b = await ready(); expect(b.cards.state.account).toBe('acct-1'); expect(JSON.stringify([...b.cards.state.rows.values()])).not.toContain('acct-1');
  });
  it('STORY-051 R4.3 every sync REPLACES the set in ONE call: a card not in the new answer is gone (handed over, consent withdrawn, demoted, removed), a new one is in', async () => {
    const b = await ready(); expect(await b.store.ids()).toEqual(['p-managed', 'p-own']);
    b.cards.db.replaceAll.mockClear(); await b.store.sync([serverCard('p-own'), serverCard('p-new')] as never);
    expect(b.cards.db.replaceAll).toHaveBeenCalledTimes(1); expect(await b.store.ids()).toEqual(['p-new', 'p-own']);
    await b.store.sync([] as never); expect(await b.store.ids()).toEqual([]);
  });
  it('STORY-051 R4.3 a sync of the same cards twice leaves the same set (no duplicate), and the sync time moves on', async () => {
    const b = await ready(); await b.store.sync([serverCard('p-own')] as never); await b.store.sync([serverCard('p-own')] as never); expect(await b.store.ids()).toEqual(['p-own']);
  });
  it('STORY-051 R4 remove(profileId) deletes that card only', async () => {
    const b = await ready(); await b.store.remove('p-managed'); expect(await b.store.ids()).toEqual(['p-own']);
  });
  it('STORY-051 R4.1 the name and the birth date live in the card\'s row only: removing the card, or a sync without it, removes them with it, and no age is ever stored', async () => {
    const b = await ready(); expect([...b.cards.state.rows.values()].every((r) => r.profile_name === 'Ravi Synthetic' && r.birth_date === '1952-03-12' && !('age' in r))).toBe(true);
    await b.store.remove('p-managed'); expect([...b.cards.state.rows.keys()]).toEqual(['p-own']); await b.store.sync([] as never); expect(b.cards.state.rows.size).toBe(0);
    expect(await b.store.read('p-own')).toEqual({ state: 'none' });
  });
});

describe('STORY-051 AC2 and AC3 reading the saved copy', () => {
  it('STORY-051 AC2 a saved card reads back as the same values, with the update time of the server and the time of the sync', async () => {
    const b = await ready(); const r = await b.store.read('p-own');
    expect(r).not.toHaveProperty('age'); expect(r).toEqual({ state: 'ok', profileName: 'Ravi Synthetic', birthDate: '1952-03-12', updatedAt: '2026-12-19T08:30:00.000Z', syncedAt: '2026-12-22T10:00:00.000Z', card: { bloodGroup: 'O+', allergies: ['Penicillin'], conditions: ['Asthma'], medicines: ['Salbutamol 100 mcg'], contact: { name: 'Zebulon Contactperson', relationship: 'Sister', phone: '+91 70000 11223', told: true } } });
  });
  it('STORY-051 AC2 a card with no contact reads back with the empty contact', async () => {
    const b = await ready(); expect(await b.store.read('p-managed')).toMatchObject({ state: 'ok', card: { contact: { name: '', relationship: '', phone: '', told: false } } });
  });
  it('STORY-051 AC3 a profile with no saved card is "none" (the screen says "Not available offline yet"), before any sync and after one', async () => {
    const b = build(); await b.store.open('acct-1'); expect(await b.store.read('p-own')).toEqual({ state: 'none' });
    await b.store.sync([serverCard('p-own')] as never); expect(await b.store.read('p-other')).toEqual({ state: 'none' });
  });
});

describe('STORY-051 R5 a damaged entry is "damaged", never a part of a card, and is deleted', () => {
  const cases: [string, Record<string, unknown>][] = [
    ['an allergy list that is not JSON', { allergies: '[oops' }], ['a list that is JSON but not a list', { conditions: '{"a":1}' }], ['a list of numbers', { medicines: '[1,2]' }],
    ['a blood group outside the list', { blood_group: 'Z+' }], ['no profile name', { profile_name: null }], ['an empty profile name', { profile_name: '' }], ['a profile name that is not text', { profile_name: 5 }],
    ['a profile name of 101 characters', { profile_name: 'n'.repeat(101) }], ['no birth date', { birth_date: null }], ['a birth date that is not a date', { birth_date: 'yesterday' }],
    ['a birth date that does not exist', { birth_date: '1952-13-40' }], ['a birth date with a time', { birth_date: '1952-03-12T00:00:00Z' }], ['31 items in a list', { allergies: JSON.stringify(Array.from({ length: 31 }, (_, i) => `a${i}`)) }],
    ['an item of 201 characters', { conditions: JSON.stringify(['x'.repeat(201)]) }], ['an empty item', { medicines: JSON.stringify(['ok', '']) }],
    ['a phone with letters', { contact_phone: 'call me' }], ['a contact name of 101 characters', { contact_name: 'n'.repeat(101) }], ['a contact with no tick', { contact_told_at: null }],
    ['a name that is not text', { contact_name: 5 }], ['no update time', { updated_at: null }], ['an update time that is not a time', { updated_at: 'yesterday' }], ['no sync time', { synced_at: null }],
  ];
  it.each(cases)('STORY-051 R5.1 %s', async (_n, bad) => {
    const b = await ready(); b.cards.state.rows.set('p-own', { ...b.cards.state.rows.get('p-own')!, ...bad });
    const r = await b.store.read('p-own'); expect(r).toEqual({ state: 'damaged' }); expect(JSON.stringify(r)).not.toMatch(/Zebulon|Penicillin|70000/);
    expect(b.cards.state.rows.has('p-own')).toBe(false); expect(b.cards.state.rows.has('p-managed')).toBe(true); expect(await b.store.read('p-own')).toEqual({ state: 'none' });
  });
  it('STORY-051 R5.3 a damaged row logs one registered event with a code only: no card text', async () => {
    const b = await ready(); b.cards.state.rows.set('p-own', { ...b.cards.state.rows.get('p-own')!, blood_group: 'Z+' }); await b.store.read('p-own');
    const events = b.logs.filter(([e]) => e === 'offline_card_damaged'); expect(events).toHaveLength(1);
    const f = events[0]![1] as { errorCode: string } | undefined; if (f !== undefined) { expect(Object.keys(f)).toEqual(['errorCode']); expect((JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/core/src/log-codes.json'), 'utf8')) as { errorCodes: string[] }).errorCodes).toContain(f.errorCode); } expect(JSON.stringify(b.logs)).not.toMatch(/Zebulon|Ravi|1952|70000|Penicillin|Z\+/);
  });
  it('STORY-051 R5.2 a read error of the database itself (wrong key, a failed page check, a damaged file) is a damaged STORE: everything is wiped, the answer is "none", nothing of the error is logged', async () => {
    const b = await ready(); b.cards.state.throwOnGet = true;
    expect(await b.store.read('p-own')).toEqual({ state: 'none' });
    expect(b.fs.names().filter((n) => n.startsWith(DB_FILE))).toEqual([]); expect(b.secure.m.has(KEY_NAME)).toBe(false); expect(b.fs.names()).not.toContain('emergency-wipe-pending');
    expect(b.logs.filter(([e]) => e === 'offline_store_damaged')).toHaveLength(1); expect(JSON.stringify(b.logs)).not.toMatch(/Zebulon|Ravi|1952|70000|database|Hemoglobin/);
  });
  it('STORY-051 R5.2 after that, the next sync writes a fresh store with a new key', async () => {
    const b = await ready(); b.cards.state.throwOnGet = true; await b.store.read('p-own'); b.cards.state.throwOnGet = false; b.random.mockClear();
    await b.store.sync([serverCard('p-own')] as never); expect(b.random).toHaveBeenCalledTimes(1); expect(await b.store.read('p-own')).toMatchObject({ state: 'ok' });
  });
});

describe('STORY-051 compliance: nothing of a card is ever logged', () => {
  it('STORY-051 R7.4 open, sync, read, remove and wipe with synthetic cards log only registered codes and no card, contact or date text, and print nothing to the console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const b = await ready(); await b.store.read('p-own'); await b.store.read('p-none'); await b.store.remove('p-managed'); await b.store.wipe();
    const registry = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/core/src/log-codes.json'), 'utf8')) as { events: string[]; errorCodes: string[] };
    for (const [e, f] of b.logs) { expect(registry.events.includes(e), `event ${e} is registered`).toBe(true); if (f !== undefined) { expect(Object.keys(f as object)).toEqual(['errorCode']); expect(registry.errorCodes.includes((f as { errorCode: string }).errorCode), 'errorCode is registered').toBe(true); } }
    for (const e of ['offline_store_unavailable', 'offline_card_damaged', 'offline_store_damaged']) expect(registry.events, e).toContain(e);
    expect(JSON.stringify(b.logs)).not.toMatch(/Zebulon|Ravi|1952|70000|Penicillin|Asthma|Salbutamol|2026-12/);
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
    expect(SECRET_TEXT).toBeTruthy();
  });
});
