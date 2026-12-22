// S5-B3 (E2E build only, see db-selfcheck.ts): the phone-side ports of the self-check, and the answer as one word.
import { log } from '@fhr/core';
import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import { fileSystemPort, offlineDir, secureStorePort } from './adapters.ts';
import { runDbSelfCheck } from './db-selfcheck.ts';
import { DB_FILE, KEY_NAME } from './emergency-store.ts';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** One code-only log line per step (registered events, no field): lets the run's logcat say how far the check got. */
function step(s: 'start' | 'stored_open_ok' | 'stored_open_fail' | 'random_rejected' | 'random_accepted' | 'done' | 'timeout'): void {
  switch (s) {
    case 'start': log('db_selfcheck_start'); return;
    case 'stored_open_ok': log('db_selfcheck_stored_open_ok'); return;
    case 'stored_open_fail': log('db_selfcheck_stored_open_fail'); return;
    case 'random_rejected': log('db_selfcheck_random_rejected'); return;
    case 'random_accepted': log('db_selfcheck_random_accepted'); return;
    case 'timeout': log('db_selfcheck_timeout'); return;
    case 'done': log('db_selfcheck_done'); return;
  }
}

/** Always answers within about 15 s: a check that has not finished by then is a fail, so a marker is always drawn. */
export async function dbSelfCheck(): Promise<'pass' | 'fail'> {
  const limit = new Promise<'fail'>((r) => setTimeout(() => { step('timeout'); r('fail'); }, 14_000));
  return Promise.race([check(), limit]);
}

async function check(): Promise<'pass' | 'fail'> {
  try {
    const dir = await offlineDir();
    const ok = await runDbSelfCheck({
      open: async () => {
        // never create a database: with no file there is nothing to check (opening would leave an empty one behind)
        if (!(await fileSystemPort.exists(`${dir}/${DB_FILE}`))) throw new Error('no_database');
        const db = await SQLite.openDatabaseAsync(DB_FILE, { useNewConnection: true }, dir);
        return { exec: (sql) => db.execAsync(sql), query: (sql) => db.getAllAsync<Record<string, unknown>>(sql), close: () => db.closeAsync() };
      },
      storedKey: () => secureStorePort.get(KEY_NAME),
      randomKey: () => hex(Crypto.getRandomBytes(32)),
      trace: step,
    });
    return ok ? 'pass' : 'fail';
  } catch { return 'fail'; }
}
