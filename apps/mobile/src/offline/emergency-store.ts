// S5-B3, STORY-051 AC2 and AC3, STORY-080, security R1 to R6: the encrypted offline copy of the emergency cards, through ports (the file system, secure storage, the CSPRNG, the encrypted database) so it can be
// tested without a device. The copy holds the cards of the person and of the profiles they manage, and nothing else; every sync REPLACES the whole set in one call; the key is 32 random bytes made on the phone at
// the first write and kept in secure storage; no card text, name, date or key is ever logged. Contract: docs/testing/s5/S5-B3.md.
import { BLOOD_GROUPS } from '@fhr/core';
import { ALLOWED_COLUMNS } from './cards-schema.ts';

export const DB_FILE = 'emergency-cards.db';
export const WIPE_MARKER = 'emergency-wipe-pending';
export const KEY_NAME = 'offline_store_key';

export interface CardsDb {
  accountId(): Promise<string | null>;
  setAccountId(id: string): Promise<void>;
  /** ONE transaction: the whole saved set is replaced. */
  replaceAll(rows: Record<string, unknown>[]): Promise<void>;
  get(profileId: string): Promise<Record<string, unknown> | null>;
  ids(): Promise<string[]>;
  remove(profileId: string): Promise<void>;
  close(): Promise<void>;
}
export interface StorePorts {
  dir: string;
  fs: { list(dir: string): Promise<string[]>; exists(path: string): Promise<boolean>; write(path: string, text: string): Promise<void>; remove(path: string): Promise<void> };
  secure: { get(name: string): Promise<string | null>; set(name: string, value: string): Promise<void>; delete(name: string): Promise<void> };
  randomBytes(n: number): Uint8Array;
  /** The encrypted database at `path` opened with the 64-hex key, or null when SQLCipher is not active (openEncryptedDb says so). */
  openCards(path: string, keyHex: string): Promise<CardsDb | null>;
  log(event: string, fields?: { errorCode: string }): void;
  /** Code-only lifecycle lines for the device runs: offline_store_opened, offline_store_created, offline_wipe_done. No field, no text. */
  trace?(event: string): void;
  now(): Date;
}
export interface ServerCard {
  profileId: string; profileName: string; birthDate: string; updatedAt: string;
  row: { blood_group: string | null; allergies: string[]; conditions: string[]; medicines: string[]; contact_name: string | null; contact_relationship: string | null; contact_phone: string | null; contact_told_at: string | null };
}
export interface SavedCard {
  bloodGroup: string | null; allergies: string[]; conditions: string[]; medicines: string[];
  contact: { name: string; relationship: string; phone: string; told: boolean };
}
export type ReadResult =
  | { state: 'ok'; profileName: string; birthDate: string; updatedAt: string; syncedAt: string; card: SavedCard }
  | { state: 'none' } | { state: 'damaged' } | { state: 'unavailable' };
export type OpenState = 'ready' | 'empty' | 'unavailable';

const hex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max;
const orEmptyText = (v: unknown, max: number): boolean => v === null || (typeof v === 'string' && v.length <= max);
function isDay(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  return d.getUTCFullYear() === +m[1]! && d.getUTCMonth() === +m[2]! - 1 && d.getUTCDate() === +m[3]!;
}
const isInstant = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
function list(v: unknown): string[] | null {
  if (typeof v !== 'string') return null;
  let a: unknown;
  try { a = JSON.parse(v); } catch { return null; }
  if (!Array.isArray(a) || a.length > 30 || !a.every((x) => isText(x, 200))) return null;
  return a as string[];
}

/** The saved row as a card, or null when any part of it is not valid: a damaged entry is never shown as part of a card. */
function rowToSaved(r: Record<string, unknown>): { card: SavedCard; profileName: string; birthDate: string; updatedAt: string; syncedAt: string } | null {
  const allergies = list(r['allergies']); const conditions = list(r['conditions']); const medicines = list(r['medicines']);
  if (!allergies || !conditions || !medicines) return null;
  const bg = r['blood_group'];
  if (bg !== null && !(typeof bg === 'string' && (BLOOD_GROUPS as readonly string[]).includes(bg))) return null;
  if (!isText(r['profile_name'], 100) || !isDay(r['birth_date']) || !isInstant(r['updated_at']) || !isInstant(r['synced_at'])) return null;
  if (!orEmptyText(r['contact_name'], 100) || !orEmptyText(r['contact_relationship'], 100)) return null;
  const phone = r['contact_phone'];
  if (!(phone === null || (typeof phone === 'string' && /^[0-9 +()-]{1,20}$/.test(phone) && /[0-9]/.test(phone)))) return null;
  const told = r['contact_told_at'];
  if (!(told === null || isInstant(told))) return null;
  const hasContact = [r['contact_name'], r['contact_relationship'], phone].some((x) => typeof x === 'string' && x !== '');
  if (hasContact && told === null) return null;
  return {
    profileName: r['profile_name'], birthDate: r['birth_date'], updatedAt: r['updated_at'], syncedAt: r['synced_at'],
    card: {
      bloodGroup: bg, allergies, conditions, medicines,
      contact: { name: (r['contact_name'] as string | null) ?? '', relationship: (r['contact_relationship'] as string | null) ?? '', phone: (phone as string | null) ?? '', told: typeof told === 'string' },
    },
  };
}

export function createEmergencyStore(p: StorePorts) {
  const path = (n: string) => `${p.dir}/${n}`;
  let db: CardsDb | null = null;
  let account: string | null = null;
  let unavailable = false;
  /** Bumped by every wipe (STORY-080 AC3): a sync or an open that began before a wipe writes nothing after it (no file, no key), whatever the server answers later. */
  let gen = 0;

  /** The wipe, in this order: the marker FIRST, the handle closed, every file with the database name as prefix, the key, the marker LAST. A failure leaves the marker (the next launch finishes it) and is thrown to the caller. */
  /** Wipes run one after the other (the sign-out button and the SIGNED_OUT event both end the session): two at once could delete under each other. */
  let chain: Promise<void> = Promise.resolve();
  function queued(): Promise<void> { const r = chain.then(doWipe); chain = r.catch(() => {}); return r; }
  async function doWipe(): Promise<void> {
    await p.fs.write(path(WIPE_MARKER), '1');
    const open = db; db = null;
    if (open) { try { await open.close(); } catch { /* the files are deleted all the same */ } }
    const names = await p.fs.list(p.dir);
    for (const n of names.filter((x) => x.startsWith(DB_FILE))) await p.fs.remove(path(n));
    // nothing with the database name may be left (a file that came back, or a delete that did not take): once more, and then the wipe fails and its marker stays, so the next launch finishes it
    const left = (await p.fs.list(p.dir)).filter((x) => x.startsWith(DB_FILE));
    for (const n of left) await p.fs.remove(path(n));
    if ((await p.fs.list(p.dir)).some((x) => x.startsWith(DB_FILE))) throw new Error('wipe_incomplete');
    await p.secure.delete(KEY_NAME);
    await p.fs.remove(path(WIPE_MARKER));
    p.trace?.('offline_wipe_done');
  }
  /** The wipe of a sign-out or any other way out of the account: it also forgets the account and bumps the generation, so a sync that was already under way writes nothing after it. */
  async function wipe(): Promise<void> {
    gen += 1; account = null;
    return queued();
  }
  async function tryWipe(): Promise<void> { try { await queued(); } catch { /* the marker stays: finished at the next launch, before anything is read */ } }

  async function storeDamaged(): Promise<void> {
    await tryWipe();
    p.log('offline_store_damaged', { errorCode: 'store_unreadable' });
  }

  /** `since` is the generation the caller saw when its sign-in began (`generation()`): when a wipe has run since, the start is stale (the person signed out meanwhile) and sets no account. */
  async function open(accountId: string, since?: number): Promise<OpenState> {
    if (since !== undefined && since !== gen) return 'empty';
    const g0 = gen;
    account = accountId;
    if (unavailable) return 'unavailable';
    // a wipe that did not finish comes first, before anything is read
    if (await p.fs.exists(path(WIPE_MARKER))) { await tryWipe(); return 'empty'; }
    const present = (await p.fs.list(p.dir)).some((n) => n.startsWith(DB_FILE));
    if (!present) return 'empty';
    const key = await p.secure.get(KEY_NAME);
    if (!key) { await tryWipe(); return 'empty'; } // no key for a file that exists: never a new key over an old file
    let handle: CardsDb | null;
    try { handle = await p.openCards(path(DB_FILE), key); } catch { await storeDamaged(); return 'empty'; }
    if (!handle) { unavailable = true; await tryWipe(); p.log('offline_store_unavailable', { errorCode: 'sqlcipher_missing' }); return 'unavailable'; }
    const kept = await handle.accountId().catch(() => null);
    if (kept !== accountId) { try { await handle.close(); } catch { /* ignore */ } await tryWipe(); return 'empty'; }
    if (g0 !== gen) { try { await handle.close(); } catch { /* ignore */ } return 'empty'; }
    db = handle;
    p.trace?.('offline_store_opened');
    return 'ready';
  }

  /** The database for a write: the existing one, or a new one with a key made now (32 random bytes, 64 hex, kept in secure storage). Null when SQLCipher is not active: no copy is kept. */
  async function openForWrite(): Promise<CardsDb | null> {
    if (db) return db;
    if (unavailable || account === null) return null;
    const g = gen; const who = account;
    let key = await p.secure.get(KEY_NAME);
    if (g !== gen) return null;
    if (!key) {
      key = hex(p.randomBytes(32));
      await p.secure.set(KEY_NAME, key);
      if (g !== gen) { await p.secure.delete(KEY_NAME).catch(() => {}); return null; } // a wipe ran while the key was being saved: it is not kept
    }
    let handle: CardsDb | null;
    try { handle = await p.openCards(path(DB_FILE), key); } catch { if (g !== gen) { await cleanupAfterWipe(); return null; } await storeDamaged(); return null; }
    if (g !== gen) { if (handle) { try { await handle.close(); } catch { /* ignore */ } } await cleanupAfterWipe(); return null; }
    if (!handle) { unavailable = true; await tryWipe(); p.log('offline_store_unavailable', { errorCode: 'sqlcipher_missing' }); return null; }
    await handle.setAccountId(who);
    if (g !== gen) { try { await handle.close(); } catch { /* ignore */ } await cleanupAfterWipe(); return null; }
    db = handle;
    p.trace?.('offline_store_created');
    return handle;
  }

  /** A wipe ran while this call was creating the key or the file: when no account has been opened since, take away what it made. */
  async function cleanupAfterWipe(): Promise<void> {
    if (account === null) await tryWipe();
  }

  /** True when the copy was written; false when no copy is kept (SQLCipher is not active, or the write failed). */
  async function sync(cards: ServerCard[]): Promise<boolean> {
    if (account === null) throw new Error('store_not_open');
    const g = gen;
    const handle = await openForWrite();
    if (!handle || g !== gen) return false;
    const syncedAt = p.now().toISOString();
    const rows = cards.map((c) => ({
      profile_id: c.profileId, profile_name: c.profileName, birth_date: c.birthDate, blood_group: c.row.blood_group,
      allergies: JSON.stringify(c.row.allergies), conditions: JSON.stringify(c.row.conditions), medicines: JSON.stringify(c.row.medicines),
      contact_name: c.row.contact_name, contact_relationship: c.row.contact_relationship, contact_phone: c.row.contact_phone, contact_told_at: c.row.contact_told_at,
      updated_at: c.updatedAt, synced_at: syncedAt,
    }));
    for (const r of rows) if (Object.keys(r).length !== ALLOWED_COLUMNS.emergency_cards.length) throw new Error('store_schema');
    try { await handle.replaceAll(rows); } catch { if (g !== gen) return false; await storeDamaged(); return false; }
    if (g !== gen) { await cleanupAfterWipe(); return false; }
    return true;
  }

  async function read(profileId: string): Promise<ReadResult> {
    if (unavailable) return { state: 'unavailable' };
    if (!db) return { state: 'none' };
    let row: Record<string, unknown> | null;
    try { row = await db.get(profileId); } catch { await storeDamaged(); return { state: 'none' }; }
    if (!row) return { state: 'none' };
    const saved = rowToSaved(row);
    if (!saved) {
      try { await db.remove(profileId); } catch { /* the entry is not shown either way */ }
      p.log('offline_card_damaged', { errorCode: 'card_invalid' });
      return { state: 'damaged' };
    }
    return { state: 'ok', ...saved };
  }

  async function ids(): Promise<string[]> {
    if (!db) return [];
    try { return await db.ids(); } catch { await storeDamaged(); return []; }
  }
  async function remove(profileId: string): Promise<void> {
    if (!db) return;
    try { await db.remove(profileId); } catch { await storeDamaged(); }
  }

  return { open, sync, read, ids, remove, wipe, generation: () => gen };
}
export type EmergencyStore = ReturnType<typeof createEmergencyStore>;
