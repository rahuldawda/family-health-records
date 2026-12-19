// Daily storage and database usage check. Opens or updates ONE GitHub issue with numbers only when either is
// at or over 70% of its free limit. Only node: built-ins (S3 reads shell out to the aws CLI in the CLI wiring).
// STORY-099 AC6, AC7.
import { raiseIssue, type GithubTarget } from './github.ts';
import { listAllVersions, listCurrent, totalBytes } from './s3.ts';

export interface Limits { storageBytes: number; dbBytes: number; alertRatio: number }
export const DEFAULT_LIMITS: Limits = { storageBytes: 20e9, dbBytes: 0.5e9, alertRatio: 0.7 };

export interface Usage { r2Bytes: number; b2DocsBytes: number; b2BackupBytes: number; dbBytes: number }
export interface Evaluation {
  storageBytes: number; storageLimitBytes: number; storagePercent: number;
  dbBytes: number; dbLimitBytes: number; dbPercent: number;
  storageOver: boolean; dbOver: boolean;
}

// Integer-safe: over means bytes * 10 >= limit * 7, with the ratio expressed in tenths.
const over = (bytes: number, limit: number, ratio: number) => bytes * 10 >= limit * Math.round(ratio * 10);
// Truncated (never rounded up) to one decimal.
const percent = (bytes: number, limit: number) => Math.floor((bytes * 1000) / limit) / 10;

export function evaluateUsage(u: Usage, limits: Limits = DEFAULT_LIMITS): Evaluation {
  const storageBytes = u.r2Bytes + u.b2DocsBytes + u.b2BackupBytes;
  return {
    storageBytes, storageLimitBytes: limits.storageBytes, storagePercent: percent(storageBytes, limits.storageBytes),
    dbBytes: u.dbBytes, dbLimitBytes: limits.dbBytes, dbPercent: percent(u.dbBytes, limits.dbBytes),
    storageOver: over(storageBytes, limits.storageBytes, limits.alertRatio),
    dbOver: over(u.dbBytes, limits.dbBytes, limits.alertRatio),
  };
}

export function renderAlertBody(e: Evaluation): string {
  return [
    `storage_bytes: ${e.storageBytes}`,
    `storage_limit_bytes: ${e.storageLimitBytes}`,
    `storage_percent: ${e.storagePercent.toFixed(1)}`,
    `db_bytes: ${e.dbBytes}`,
    `db_limit_bytes: ${e.dbLimitBytes}`,
    `db_percent: ${e.dbPercent.toFixed(1)}`,
  ].join('\n') + '\n';
}

export async function runUsage(o: {
  fetch: typeof globalThis.fetch;
  github: GithubTarget;
  supabase: { baseUrl: string; jobSecret: string };
  measure: { r2Bytes(): Promise<number>; b2Bytes(bucket: 'documents-overflow' | 'db-backups'): Promise<number> };
  limits?: Limits;
}): Promise<{ alerted: boolean }> {
  const res = await o.fetch(`${o.supabase.baseUrl}/functions/v1/ops-usage`, {
    method: 'POST',
    headers: { 'x-job-secret': o.supabase.jobSecret, 'content-type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status !== 200) throw new Error('ops_usage_failed');
  const { db_bytes: dbBytes } = (await res.json()) as { db_bytes?: unknown };
  if (typeof dbBytes !== 'number') throw new Error('ops_usage_failed');

  const usage: Usage = {
    r2Bytes: await o.measure.r2Bytes(),
    b2DocsBytes: await o.measure.b2Bytes('documents-overflow'),
    b2BackupBytes: await o.measure.b2Bytes('db-backups'),
    dbBytes,
  };
  const e = evaluateUsage(usage, o.limits);
  if (!e.storageOver && !e.dbOver) return { alerted: false };
  await raiseIssue(o.fetch, o.github, { title: 'Usage alert', label: 'usage-alert', body: renderAlertBody(e) });
  return { alerted: true };
}

async function main(): Promise<number> {
  const need = (k: string) => process.env[k] ?? '';
  const baseUrl = need('SUPABASE_URL').replace(/\/+$/, '');
  const required = ['JOB_SECRET', 'GITHUB_TOKEN', 'GITHUB_REPOSITORY', 'B2_S3_ENDPOINT', 'B2_USAGE_KEY_ID', 'B2_USAGE_APPLICATION_KEY', 'R2_ACCOUNT_ID', 'R2_BUCKET', 'R2_USAGE_ACCESS_KEY_ID', 'R2_USAGE_SECRET_ACCESS_KEY'];
  if (!baseUrl || required.some((k) => !need(k))) {
    process.stdout.write('error:config\n');
    return 1;
  }
  const b2 = (bucket: string) => ({ endpoint: need('B2_S3_ENDPOINT'), bucket, accessKeyId: need('B2_USAGE_KEY_ID'), secretAccessKey: need('B2_USAGE_APPLICATION_KEY'), ...(process.env.B2_REGION ? { region: process.env.B2_REGION } : {}) });
  const r2 = { endpoint: `https://${need('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`, bucket: need('R2_BUCKET'), accessKeyId: need('R2_USAGE_ACCESS_KEY_ID'), secretAccessKey: need('R2_USAGE_SECRET_ACCESS_KEY'), region: 'auto' };
  const bucketNames = { 'documents-overflow': need('B2_DOCS_BUCKET') || 'documents-overflow', 'db-backups': need('B2_BACKUP_BUCKET') || 'db-backups' } as const;
  try {
    const r = await runUsage({
      fetch: globalThis.fetch,
      github: { repo: need('GITHUB_REPOSITORY'), token: need('GITHUB_TOKEN') },
      supabase: { baseUrl, jobSecret: need('JOB_SECRET') },
      measure: {
        r2Bytes: async () => totalBytes(listCurrent(r2)),
        b2Bytes: async (bucket) => totalBytes(listAllVersions(b2(bucketNames[bucket]))),
      },
    });
    process.stdout.write(r.alerted ? 'alert\n' : 'ok\n');
    return 0;
  } catch {
    process.stdout.write('error:measurement_failed\n');
    return 1;
  }
}

if (import.meta.main) process.exitCode = await main();
