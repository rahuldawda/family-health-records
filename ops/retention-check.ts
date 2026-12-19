// Checks that no stored dump (hidden versions included) is older than the retention window. Only node: built-ins.
// STORY-098 AC5. CLI: `node ops/retention-check.ts --stdin` reads a JSON array of {key,lastModified,hidden?}.
export interface ListedObject { key: string; lastModified: string; hidden?: boolean }

const DUMP_KEY = /^db-\d{4}-\d{2}-\d{2}\.dump\.age$/;
const DAY_MS = 86_400_000;

export function checkRetention(listing: ListedObject[], now: Date, maxAgeDays = 7): { ok: boolean; tooOld: number } {
  const limit = maxAgeDays * DAY_MS;
  let tooOld = 0;
  for (const o of listing) {
    if (!DUMP_KEY.test(o.key)) continue;
    if (now.getTime() - new Date(o.lastModified).getTime() > limit) tooOld += 1;
  }
  return { ok: tooOld === 0, tooOld };
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(c as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}

async function main(): Promise<number> {
  try {
    if (!process.argv.includes('--stdin')) throw new Error('usage');
    const parsed = JSON.parse(await readStdin()) as ListedObject[] | null;
    const listing = parsed === null ? [] : parsed; // an empty bucket makes the aws --query answer null
    const now = process.env.RETENTION_NOW ? new Date(process.env.RETENTION_NOW) : new Date();
    if (Number.isNaN(now.getTime()) || !Array.isArray(listing)) throw new Error('input');
    const ok = checkRetention(listing, now).ok;
    process.stdout.write(ok ? 'PASS\n' : 'FAIL\n');
    return ok ? 0 : 1;
  } catch {
    process.stdout.write('FAIL\n');
    return 1;
  }
}

if (import.meta.main) process.exitCode = await main();
