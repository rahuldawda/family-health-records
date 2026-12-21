// S5-B3, security R1 and R2: the offline store opens only when SQLCipher is really active. On every open, in this order and with nothing in between: open the file, `PRAGMA key` with the 64-hex key as the FIRST
// statement on the handle, then `PRAGMA cipher_version`. An empty, missing or failing answer closes the handle and answers { ok: false }: the caller deletes the file, keeps no offline copy and logs
// `offline_store_unavailable`. Nothing is thrown, logged or printed here, and the key appears in the one PRAGMA key statement and nowhere else. The real handle is expo-sqlite built with useSQLCipher
// (adapters/expo-sqlite-adapter.ts); without it `PRAGMA key` does nothing and the file would stay plain, which is exactly what the cipher_version check catches.

export interface RawDb {
  exec(sql: string): Promise<void>;
  query(sql: string): Promise<Record<string, unknown>[]>;
  close(): Promise<void>;
}

const KEY_HEX = /^[0-9a-f]{64}$/;

export async function openEncryptedDb(o: { open: (path: string) => Promise<RawDb>; path: string; keyHex: string }): Promise<{ ok: true; db: RawDb } | { ok: false }> {
  if (!KEY_HEX.test(o.keyHex)) return { ok: false };
  let db: RawDb | null = null;
  try {
    db = await o.open(o.path);
    // the raw-key form: 32 bytes used as they are, no derivation
    await db.exec(`PRAGMA key = "x'${o.keyHex}'";`);
    const rows = await db.query('PRAGMA cipher_version;');
    const version = rows[0]?.['cipher_version'];
    if (typeof version === 'string' && version.trim() !== '') return { ok: true, db };
  } catch { /* nothing of the error is read: it may carry the key or a value */ }
  if (db) { try { await db.close(); } catch { /* a handle that cannot be closed changes nothing */ } }
  return { ok: false };
}

/** `openEncryptedDb` with the reason for a refusal (L-B3-2): `no_cipher` when SQLCipher answered the version question with nothing (a plain SQLite: no copy can be kept), `unreadable` for every other failure (the file cannot be opened,
 *  the key statement or the query fails: a damaged store). The store logs the two with different registered codes. */
export async function openEncryptedDbWhy(o: Parameters<typeof openEncryptedDb>[0]): Promise<{ ok: true; db: RawDb } | { ok: false; reason: 'no_cipher' | 'unreadable' }> {
  let answeredEmpty = false;
  const res = await openEncryptedDb({
    ...o,
    open: async (path) => {
      const raw = await o.open(path);
      return {
        ...raw,
        query: async (sql) => {
          const rows = await raw.query(sql);
          if (/cipher_version/i.test(sql)) { const v = rows[0]?.['cipher_version']; answeredEmpty = !(typeof v === 'string' && v.trim() !== ''); }
          return rows;
        },
      };
    },
  });
  if (res.ok) return res;
  return { ok: false, reason: answeredEmpty ? 'no_cipher' : 'unreadable' };
}
