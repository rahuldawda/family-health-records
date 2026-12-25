// Backend-side view of the shared flow helpers (e2e/support/flow.ts): the same functions, plus a pg-based Db.
import pg from 'pg';
import type { Db } from '../../../../../e2e/support/seed.ts';
import { assertLocalDatabase } from '../../../../../e2e/support/local-only.ts';
export * from '../../../../../e2e/support/flow.ts';
export { IDS, FAMILY, TEXT_VERSIONS, randomToken } from '../../../../../e2e/support/seed.ts';
export { IDENTITIES, mintViaHttp } from '../../../../../e2e/support/standin-oidc.ts';
import { DB_URL } from '../../../../../e2e/support/flow.ts';

export async function openDb(): Promise<Db & { client: pg.Client; close(): Promise<void> }> {
  assertLocalDatabase(DB_URL);
  const client = new pg.Client({ connectionString: DB_URL });
  await client.connect();
  return {
    client,
    exec: async (sql) => { await client.query(sql); },
    rows: async (sql) => {
      const r = await client.query({ text: sql, rowMode: 'array' });
      const res = Array.isArray(r) ? r[r.length - 1]! : r;
      return res.rows.map((row: unknown[]) => row.map((v) => (v === null ? '' : String(v))));
    },
    close: () => client.end(),
  };
}
