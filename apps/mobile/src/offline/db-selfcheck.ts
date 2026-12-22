// S5-B3, security R1.3 (E2E build only; AppRoot requires the device wiring inside the literal `process.env.EXPO_PUBLIC_E2E_STANDIN === '1'` test, so Metro strips it from every other build): the app proves for itself that the
// offline database is encrypted with the key it keeps. The key never leaves the app: it is read from secure storage here, used in the PRAGMA key statement of `openEncryptedDb`, and nothing is printed, logged or drawn
// but "pass" or "fail". With the stored key the database must open and `emergency_cards` must answer; with a random 32-byte key it must fail (SQLCipher answers "file is not a database" at the first read).
import { openEncryptedDb, type RawDb } from './encrypted-db.ts';

export interface SelfCheckPorts {
  /** Opens the database file (no key yet). */
  open: () => Promise<RawDb>;
  /** The stored 64-hex key, or null when none is kept. */
  storedKey: () => Promise<string | null>;
  /** A fresh random 64-hex key. */
  randomKey: () => string;
  /** Pause between tries of the first half (default 2 s): the copy is written a moment after the card is shown, so the file or key may not be there yet when the link arrives. */
  wait?: () => Promise<void>;
  /** One word per step, for a code-only log line (E2E build): start, stored_open_ok, stored_open_fail, random_rejected, random_accepted, done. Never a key, a path or an error text. */
  trace?: (step: 'start' | 'stored_open_ok' | 'stored_open_fail' | 'random_rejected' | 'random_accepted' | 'done') => void;
}

const TRIES = 5;

async function answers(ports: SelfCheckPorts, keyHex: string): Promise<boolean> {
  const res = await openEncryptedDb({ open: ports.open, path: '', keyHex });
  if (!res.ok) return false;
  try {
    await res.db.query('SELECT count(*) AS n FROM emergency_cards;');
    return true;
  } catch {
    return false;
  } finally {
    try { await res.db.close(); } catch { /* nothing to do */ }
  }
}

/** True only when the stored key opens the database and a random key does not. Never throws; nothing of a key or an error leaves it. */
export async function runDbSelfCheck(ports: SelfCheckPorts): Promise<boolean> {
  const trace = ports.trace ?? (() => {});
  try {
    trace('start');
    let opened = false;
    for (let n = 0; n < TRIES && !opened; n += 1) {
      if (n > 0) await (ports.wait ?? (() => new Promise<void>((r) => setTimeout(r, 1500))))();
      const key = await ports.storedKey();
      opened = key !== null && await answers(ports, key);
    }
    trace(opened ? 'stored_open_ok' : 'stored_open_fail');
    if (!opened) return false;
    const accepted = await answers(ports, ports.randomKey());
    trace(accepted ? 'random_accepted' : 'random_rejected');
    return !accepted;
  } catch {
    return false;
  } finally {
    trace('done');
  }
}
