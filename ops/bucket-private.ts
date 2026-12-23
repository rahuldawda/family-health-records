// Daily check that the buckets answer an unsigned GET with 401/403. A 2xx raises one GitHub issue that names only the
// bucket. The two Backblaze buckets are always checked (list-only key); R2 only when its usage settings are set, with a
// warning otherwise (security HV2). Only node: built-ins. STORY-099 AC8.
import { raiseIssue, type GithubTarget } from './github.ts';
import { listCurrent, type S3Config } from './s3.ts';

export type Target = { name: 'documents' | 'documents-overflow' | 'db-backups' | (string & {}); url: string };
export interface BucketCheck { ok: boolean; exposed: string[]; inconclusive: string[] }

export async function checkBucketsPrivate(o: { fetch: typeof globalThis.fetch; targets: Target[] }): Promise<BucketCheck> {
  const exposed: string[] = [];
  const inconclusive: string[] = [];
  for (const t of o.targets) {
    try {
      const res = await o.fetch(t.url, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(20_000) });
      void res.body?.cancel();
      if (res.status === 401 || res.status === 403) continue;
      if (res.status >= 200 && res.status < 300) exposed.push(t.name);
      else inconclusive.push(t.name);
    } catch {
      inconclusive.push(t.name);
    }
  }
  return { ok: exposed.length === 0 && inconclusive.length === 0, exposed, inconclusive };
}

export async function runBucketCheck(o: { fetch: typeof globalThis.fetch; targets: Target[]; github: GithubTarget }): Promise<BucketCheck> {
  const r = await checkBucketsPrivate(o);
  if (r.exposed.length > 0) {
    const body = r.exposed.map((n) => `exposed_bucket: ${n}`).join('\n') + '\n';
    await raiseIssue(o.fetch, o.github, { title: 'Bucket exposed', label: 'bucket-exposed', body });
  }
  return r;
}

const PROBE_KEY = '__privacy-probe__';

/** An existing key makes a 404 meaningful; for an empty bucket a missing key must still answer 401/403. */
function probeKey(cfg: S3Config, unlisted: Set<string>): string {
  try {
    return listCurrent(cfg)[0]?.key ?? PROBE_KEY;
  } catch {
    unlisted.add(cfg.bucket); // the unsigned probe still runs against the probe key, but the run is not reported as fine
    return PROBE_KEY;
  }
}
const encodeKey = (key: string) => key.split('/').map(encodeURIComponent).join('/');

async function main(): Promise<number> {
  const need = (k: string) => process.env[k] ?? '';
  const required = ['GITHUB_TOKEN', 'GITHUB_REPOSITORY', 'B2_S3_ENDPOINT', 'B2_USAGE_KEY_ID', 'B2_USAGE_APPLICATION_KEY'];
  const r2Required = ['R2_ACCOUNT_ID', 'R2_BUCKET', 'R2_USAGE_ACCESS_KEY_ID', 'R2_USAGE_SECRET_ACCESS_KEY'];
  // R2 is all or nothing: half-set settings are a mistake, not a reason to leave the check out.
  const withR2 = [...r2Required, 'R2_PUBLIC_BASE_URL'].some((k) => need(k));
  if ([...required, ...(withR2 ? r2Required : [])].some((k) => !need(k))) {
    process.stdout.write('error:config\n');
    return 1;
  }
  const unlisted = new Set<string>();
  const url = (cfg: S3Config) => `${cfg.endpoint.replace(/\/+$/, '')}/${cfg.bucket}/${encodeKey(probeKey(cfg, unlisted))}`;
  const b2 = (bucket: string): S3Config => ({ endpoint: need('B2_S3_ENDPOINT'), bucket, accessKeyId: need('B2_USAGE_KEY_ID'), secretAccessKey: need('B2_USAGE_APPLICATION_KEY'), ...(process.env.B2_REGION ? { region: process.env.B2_REGION } : {}) });
  const targets: Target[] = [];
  if (withR2) {
    const r2: S3Config = { endpoint: `https://${need('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`, bucket: need('R2_BUCKET'), accessKeyId: need('R2_USAGE_ACCESS_KEY_ID'), secretAccessKey: need('R2_USAGE_SECRET_ACCESS_KEY'), region: 'auto' };
    targets.push({ name: 'documents', url: url(r2) });
    // R2 public access is through an r2.dev or custom domain, not the S3 endpoint: probe it too when the owner sets it.
    const publicBase = need('R2_PUBLIC_BASE_URL').replace(/\/+$/, '');
    if (publicBase) targets.push({ name: 'documents', url: `${publicBase}/${encodeKey(probeKey(r2, unlisted))}` });
  } else {
    process.stdout.write('::warning title=R2 not checked::The R2 bucket was not checked for public access: its usage settings are not set. Only Backblaze was checked.\n');
  }
  targets.push({ name: 'documents-overflow', url: url(b2(need('B2_DOCS_BUCKET') || 'documents-overflow')) });
  targets.push({ name: 'db-backups', url: url(b2(need('B2_BACKUP_BUCKET') || 'db-backups')) });
  try {
    const r = await runBucketCheck({ fetch: globalThis.fetch, targets, github: { repo: need('GITHUB_REPOSITORY'), token: need('GITHUB_TOKEN') } });
    if (!r.ok) process.stdout.write(`error:buckets_not_private:exposed=${r.exposed.length},inconclusive=${r.inconclusive.length}\n`);
    else process.stdout.write(unlisted.size > 0 ? 'error:listing_failed\n' : 'ok\n');
    return r.ok && unlisted.size === 0 ? 0 : 1;
  } catch {
    process.stdout.write('error:check_failed\n');
    return 1;
  }
}

if (import.meta.main) process.exitCode = await main();
