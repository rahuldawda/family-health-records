// Unit: usage evaluation and the alert issue, with injected fetch and injected provider measurements. No network.
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_LIMITS, evaluateUsage, renderAlertBody, runUsage } from '../usage.ts';

const GB = 1e9;
const gh = { repo: 'owner/repo', token: 'github-token-test' };
const supabase = { baseUrl: 'https://proj.supabase.test', jobSecret: 'job-secret-test' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });

interface Call { method: string; url: string; headers: Record<string, string>; body?: any }
function harness(o: { r2?: number; docsOverflow?: number; backups?: number; db?: number; openIssues?: { number: number; title: string }[] }) {
  const calls: Call[] = [];
  const fetch = vi.fn(async (input: any, init: RequestInit = {}) => {
    const url = String(input); const method = (init.method ?? 'GET').toUpperCase();
    const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    calls.push({ method, url, headers, body: init.body ? JSON.parse(init.body as string) : undefined });
    if (url === `${supabase.baseUrl}/functions/v1/ops-usage`) return json({ db_bytes: o.db ?? 0 });
    if (url.startsWith('https://api.github.com/repos/owner/repo/issues') && method === 'GET') return json(o.openIssues ?? []);
    if (url === 'https://api.github.com/repos/owner/repo/issues' && method === 'POST') return json({ number: 5 }, 201);
    if (/\/issues\/\d+$/.test(url) && method === 'PATCH') return json({ number: 5 });
    return json({ message: 'unexpected' }, 500);
  });
  const measured: string[] = [];
  const measure = {
    r2Bytes: async () => o.r2 ?? 0,
    b2Bytes: async (bucket: 'documents-overflow' | 'db-backups') => { measured.push(bucket); return bucket === 'db-backups' ? (o.backups ?? 0) : (o.docsOverflow ?? 0); },
  };
  const run = () => runUsage({ fetch: fetch as any, github: gh, supabase, measure });
  const writes = () => calls.filter((c) => c.url.startsWith('https://api.github.com') && c.method !== 'GET');
  return { run, calls, writes, measured };
}

describe('STORY-099 usage evaluation (ops/usage.ts)', () => {
  it('STORY-099 AC6 limits are 20 GB storage and 0.5 GB database in decimal bytes, alert at 70%', () => {
    expect(DEFAULT_LIMITS).toEqual({ storageBytes: 20 * GB, dbBytes: 0.5 * GB, alertRatio: 0.7 });
  });

  it('STORY-099 AC6 storage at 69.9% is below the alert and at 70.0% is over', () => {
    const below = evaluateUsage({ r2Bytes: 13_980_000_000, b2DocsBytes: 0, b2BackupBytes: 0, dbBytes: 0 });
    expect(below.storageOver).toBe(false);
    expect(below.storagePercent).toBe(69.9);
    const at = evaluateUsage({ r2Bytes: 14_000_000_000, b2DocsBytes: 0, b2BackupBytes: 0, dbBytes: 0 });
    expect(at.storageOver).toBe(true);
    expect(at.storagePercent).toBe(70);
  });

  it('STORY-099 AC6 one byte under 70% is not over, and the percentage is truncated, never rounded up', () => {
    const e = evaluateUsage({ r2Bytes: 13_999_999_999, b2DocsBytes: 0, b2BackupBytes: 0, dbBytes: 0 });
    expect(e.storageOver).toBe(false);
    expect(e.storagePercent).toBe(69.9);
  });

  it('STORY-099 AC6 storage is R2 plus B2 documents-overflow plus B2 db-backups (backups counted)', () => {
    const e = evaluateUsage({ r2Bytes: 9 * GB, b2DocsBytes: 3 * GB, b2BackupBytes: 2 * GB, dbBytes: 0 });
    expect(e.storageBytes).toBe(14 * GB);
    expect(e.storageOver).toBe(true);
  });

  it('STORY-099 AC6 the database alert is at 70% of 0.5 GB (349,999,999 bytes is under, 350,000,000 is over)', () => {
    expect(evaluateUsage({ r2Bytes: 0, b2DocsBytes: 0, b2BackupBytes: 0, dbBytes: 349_999_999 }).dbOver).toBe(false);
    const at = evaluateUsage({ r2Bytes: 0, b2DocsBytes: 0, b2BackupBytes: 0, dbBytes: 350_000_000 });
    expect(at.dbOver).toBe(true);
    expect(at.dbPercent).toBe(70);
  });

  it('STORY-099 AC7 the alert body has only "name: number" lines (totals and percentages), nothing else', () => {
    const body = renderAlertBody(evaluateUsage({ r2Bytes: 14_000_000_000, b2DocsBytes: 0, b2BackupBytes: 0, dbBytes: 100_000_000 }));
    const lines = body.trim().split('\n');
    expect(lines.length).toBeGreaterThanOrEqual(6);
    for (const line of lines) expect(line).toMatch(/^[a-z_]+: \d+(\.\d)?$/);
    expect(lines).toContain('storage_bytes: 14000000000');
    expect(lines).toContain('storage_limit_bytes: 20000000000');
    expect(lines).toContain('storage_percent: 70.0');
    expect(lines).toContain('db_bytes: 100000000');
    expect(lines).toContain('db_limit_bytes: 500000000');
    expect(lines).toContain('db_percent: 20.0');
  });
});

describe('STORY-099 daily usage job (runUsage)', () => {
  it('STORY-099 AC6 below 70% of both limits it makes no GitHub call', async () => {
    const h = harness({ r2: 9 * GB, docsOverflow: 4_980_000_000, db: 100_000_000 });
    const r = await h.run();
    expect(r.alerted).toBe(false);
    expect(h.calls.filter((c) => c.url.startsWith('https://api.github.com'))).toEqual([]);
  });

  it('STORY-099 AC6 measures B2 documents-overflow and db-backups and reads the database size from ops-usage with the job secret', async () => {
    const h = harness({ db: 123 });
    await h.run();
    expect(h.measured.sort()).toEqual(['db-backups', 'documents-overflow']);
    const call = h.calls.find((c) => c.url === `${supabase.baseUrl}/functions/v1/ops-usage`)!;
    expect(call.method).toBe('POST');
    expect(call.headers['x-job-secret']).toBe('job-secret-test');
  });

  it('STORY-099 AC6 at 70.0% storage it opens exactly one GitHub issue with the token and a numbers-only body', async () => {
    const h = harness({ r2: 9 * GB, docsOverflow: 3 * GB, backups: 2 * GB });
    const r = await h.run();
    expect(r.alerted).toBe(true);
    expect(h.writes()).toHaveLength(1);
    const w = h.writes()[0]!;
    expect([w.method, w.url]).toEqual(['POST', 'https://api.github.com/repos/owner/repo/issues']);
    expect(w.headers.authorization).toBe('Bearer github-token-test');
    for (const line of String(w.body.body).trim().split('\n')) expect(line).toMatch(/^[a-z_]+: \d+(\.\d)?$/);
    expect(JSON.stringify(w.body)).not.toContain('job-secret-test');
  });

  it('STORY-099 AC6 with the storage over 70% and the database over 70% it still opens only ONE issue', async () => {
    const h = harness({ r2: 14 * GB, db: 400_000_000 });
    await h.run();
    expect(h.writes()).toHaveLength(1);
    expect(String(h.writes()[0]!.body.body)).toContain('db_percent: 80.0');
  });

  it('STORY-099 AC6 when an alert issue is already open it updates that issue (PATCH) and opens no second one', async () => {
    const h = harness({ r2: 15 * GB, openIssues: [{ number: 7, title: 'Usage alert' }] });
    await h.run();
    expect(h.writes()).toHaveLength(1);
    expect([h.writes()[0]!.method, h.writes()[0]!.url]).toEqual(['PATCH', 'https://api.github.com/repos/owner/repo/issues/7']);
  });

  it('STORY-099 AC6 when ops-usage fails the job rejects (it must not report "fine" on missing data)', async () => {
    const h = harness({});
    const fetch = vi.fn(async (u: any) => (String(u).endsWith('/ops-usage') ? json({ error: 'unauthorized' }, 401) : json([])));
    await expect(runUsage({ fetch: fetch as any, github: gh, supabase, measure: { r2Bytes: async () => 0, b2Bytes: async () => 0 } })).rejects.toThrow();
    void h;
  });
});
