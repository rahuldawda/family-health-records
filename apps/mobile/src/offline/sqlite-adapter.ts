// S5-B3, security R1: the encrypted database over expo-sqlite built with SQLCipher (the config plugin's useSQLCipher). `openEncryptedDb` opens it, makes `PRAGMA key` the first statement and checks
// `PRAGMA cipher_version`: without SQLCipher the answer is empty and nothing is kept. Every value goes in as a bound parameter. The file is in the no-backup folder (the `directory` argument).
import * as SQLite from 'expo-sqlite';
import { ALLOWED_COLUMNS, SCHEMA_SQL } from './cards-schema.ts';
import { openEncryptedDbWhy } from './encrypted-db.ts';
import type { CardsDb } from './emergency-store.ts';

const COLUMNS = ALLOWED_COLUMNS.emergency_cards;

export async function openSqlCipherCards(path: string, keyHex: string): Promise<CardsDb | null> {
  const cut = path.lastIndexOf('/');
  const directory = path.slice(0, cut);
  const name = path.slice(cut + 1);
  let native: SQLite.SQLiteDatabase | null = null;
  const res = await openEncryptedDbWhy({
    path, keyHex,
    open: async () => {
      native = await SQLite.openDatabaseAsync(name, { useNewConnection: true }, directory);
      const db = native;
      return { exec: (sql) => db.execAsync(sql), query: (sql) => db.getAllAsync<Record<string, unknown>>(sql), close: () => db.closeAsync() };
    },
  });
  // SQLCipher missing: null (the store logs sqlcipher_missing). Any other failure is a damaged store: thrown without text, and the store wipes it and logs store_unreadable.
  if (!res.ok) { if (res.reason === 'no_cipher') return null; throw new Error('store_unreadable'); }
  if (!native) throw new Error('store_unreadable');
  const db: SQLite.SQLiteDatabase = native;
  try {
    for (const sql of SCHEMA_SQL) await db.execAsync(sql);
  } catch { try { await db.closeAsync(); } catch { /* the caller wipes the file */ } throw new Error('store_unreadable'); }
  const insert = `INSERT INTO emergency_cards (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`;
  return {
    async accountId() { return (await db.getFirstAsync<{ account_id: string }>('SELECT account_id FROM store_meta LIMIT 1'))?.account_id ?? null; },
    async setAccountId(id) { await db.withTransactionAsync(async () => { await db.runAsync('DELETE FROM store_meta'); await db.runAsync('INSERT INTO store_meta (account_id) VALUES (?)', [id]); }); },
    async replaceAll(rows) {
      await db.withTransactionAsync(async () => {
        await db.runAsync('DELETE FROM emergency_cards');
        for (const r of rows) await db.runAsync(insert, COLUMNS.map((c) => (r[c] ?? null) as string | null));
      });
    },
    get: (profileId) => db.getFirstAsync<Record<string, unknown>>('SELECT * FROM emergency_cards WHERE profile_id = ?', [profileId]),
    async ids() { return (await db.getAllAsync<{ profile_id: string }>('SELECT profile_id FROM emergency_cards ORDER BY profile_id')).map((r) => r.profile_id); },
    async remove(profileId) { await db.runAsync('DELETE FROM emergency_cards WHERE profile_id = ?', [profileId]); },
    close: () => db.closeAsync(),
  };
}
