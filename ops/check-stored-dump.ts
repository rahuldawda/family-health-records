// Monthly check that the newest stored dump exists, is fresh (48 h) and starts with the age header.
// Reads the first bytes only; never decrypts (no key that can decrypt stored dumps exists in CI, OD-001).
// STORY-098 AC7. Prints PASS or FAIL and nothing else. Only node: built-ins.
import { listCurrent, readHead as s3ReadHead, type S3Config } from './s3.ts';

const AGE_HEADER = 'age-encryption.org/v1';
const DUMP_KEY = /^db-\d{4}-\d{2}-\d{2}\.dump\.age$/;
const MAX_AGE_MS = 48 * 3_600_000;

export interface StoredDumpDeps {
  listObjects(): Promise<{ key: string; lastModified: string }[]>;
  readHead(key: string, bytes: number): Promise<Uint8Array>;
}

export async function checkStoredDump(d: StoredDumpDeps, now: Date): Promise<'PASS' | 'FAIL'> {
  try {
    const dumps = (await d.listObjects()).filter((o) => DUMP_KEY.test(o.key));
    if (dumps.length === 0) return 'FAIL';
    const newest = dumps.reduce((a, b) => (new Date(b.lastModified).getTime() > new Date(a.lastModified).getTime() ? b : a));
    const age = now.getTime() - new Date(newest.lastModified).getTime();
    if (!(age <= MAX_AGE_MS)) return 'FAIL';
    const head = await d.readHead(newest.key, AGE_HEADER.length);
    return new TextDecoder().decode(head).startsWith(AGE_HEADER) ? 'PASS' : 'FAIL';
  } catch {
    return 'FAIL';
  }
}

async function main(): Promise<number> {
  const endpoint = process.env.B2_S3_ENDPOINT ?? '';
  const accessKeyId = process.env.B2_USAGE_KEY_ID ?? '';
  const secretAccessKey = process.env.B2_USAGE_APPLICATION_KEY ?? '';
  const bucket = process.env.B2_BACKUP_BUCKET || 'db-backups';
  let result: 'PASS' | 'FAIL' = 'FAIL';
  if (endpoint && accessKeyId && secretAccessKey) {
    const cfg: S3Config = { endpoint, bucket, accessKeyId, secretAccessKey, ...(process.env.B2_REGION ? { region: process.env.B2_REGION } : {}) };
    result = await checkStoredDump(
      { listObjects: async () => listCurrent(cfg), readHead: async (k, n) => s3ReadHead(cfg, k, n) },
      new Date(),
    );
  }
  process.stdout.write(`${result}\n`);
  return result === 'PASS' ? 0 : 1;
}

if (import.meta.main) process.exitCode = await main();
