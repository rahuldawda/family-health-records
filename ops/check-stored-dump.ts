// Monthly check that the newest stored dump exists, is fresh (48 h) and is not implausibly small.
// Uses only what a listing gives (name, date, size): the key this job holds can list and cannot read a file, because it
// also covers the documents bucket. That only an age stream is uploaded is checked in backup.sh, before the upload; the
// stored bytes are proven by the owner's quarterly restore. STORY-098 AC7. Prints PASS or FAIL. Only node: built-ins.
import { listCurrent, type S3Config } from './s3.ts';

const DUMP_KEY = /^db-\d{4}-\d{2}-\d{2}\.dump\.age$/;
const MAX_AGE_MS = 48 * 3_600_000;
// A floor against an empty or cut-off object. A dump of the migrated schema alone, encrypted, is many times this
// (docs/CI.md, "Stored dump check"); an age header with nothing behind it is a few hundred bytes.
export const MIN_DUMP_BYTES = 20_000;

export interface StoredDumpDeps {
  listObjects(): Promise<{ key: string; lastModified: string; size: number }[]>;
}

export async function checkStoredDump(d: StoredDumpDeps, now: Date): Promise<'PASS' | 'FAIL'> {
  try {
    const dumps = (await d.listObjects()).filter((o) => DUMP_KEY.test(o.key));
    if (dumps.length === 0) return 'FAIL';
    const newest = dumps.reduce((a, b) => (new Date(b.lastModified).getTime() > new Date(a.lastModified).getTime() ? b : a));
    const age = now.getTime() - new Date(newest.lastModified).getTime();
    if (!(age <= MAX_AGE_MS)) return 'FAIL';
    return newest.size >= MIN_DUMP_BYTES ? 'PASS' : 'FAIL';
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
      { listObjects: async () => listCurrent(cfg) },
      new Date(),
    );
  }
  process.stdout.write(`${result}\n`);
  return result === 'PASS' ? 0 : 1;
}

if (import.meta.main) process.exitCode = await main();
