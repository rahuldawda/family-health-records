// S5-B3 (E2E build only, see db-selfcheck.ts): the phone-side ports of the self-check, and the answer as one word.
import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import { secureStorePort, offlineDir } from './adapters.ts';
import { runDbSelfCheck } from './db-selfcheck.ts';
import { DB_FILE, KEY_NAME } from './emergency-store.ts';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

export async function dbSelfCheck(): Promise<'pass' | 'fail'> {
  try {
    const dir = await offlineDir();
    const ok = await runDbSelfCheck({
      open: async () => {
        const db = await SQLite.openDatabaseAsync(DB_FILE, undefined, dir);
        return { exec: (sql) => db.execAsync(sql), query: (sql) => db.getAllAsync<Record<string, unknown>>(sql), close: () => db.closeAsync() };
      },
      storedKey: () => secureStorePort.get(KEY_NAME),
      randomKey: () => hex(Crypto.getRandomBytes(32)),
    });
    return ok ? 'pass' : 'fail';
  } catch { return 'fail'; }
}
