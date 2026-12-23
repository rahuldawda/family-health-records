// STORY-099 AC8 (security HV2, 23 Dec 2026): the two Backblaze buckets are checked with the list-only key even while R2 usage
// keys are not set, R2 only when they are, and a check that can't run is never green without saying so.
// The real script runs with a fake `aws` on PATH and a fake `fetch` loaded before it; no network.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const script = resolve(import.meta.dirname, '../bucket-private.ts');
const b2 = { B2_S3_ENDPOINT: 'https://s3.eu-central-003.backblazeb2.com', B2_USAGE_KEY_ID: 'id', B2_USAGE_APPLICATION_KEY: 'secret', GITHUB_TOKEN: 't', GITHUB_REPOSITORY: 'owner/repo' };
const r2 = { R2_ACCOUNT_ID: 'acct', R2_BUCKET: 'fhr-documents', R2_USAGE_ACCESS_KEY_ID: 'rid', R2_USAGE_SECRET_ACCESS_KEY: 'rsecret' };

function run(env: Record<string, string>, o: { status?: number; listingFails?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-private-'));
  writeFileSync(join(dir, 'aws'), `#!/usr/bin/env bash\n${o.listingFails ? 'exit 1' : "echo '{}'"}\n`);
  chmodSync(join(dir, 'aws'), 0o755);
  writeFileSync(join(dir, 'fetch.mjs'), `import { appendFileSync } from 'node:fs';
globalThis.fetch = async (url) => {
  appendFileSync(${JSON.stringify(join(dir, 'urls'))}, String(url) + '\\n');
  if (String(url).startsWith('https://api.github.com')) return new Response('[]', { status: 200 });
  return new Response('x', { status: ${o.status ?? 403} });
};
`);
  const r = spawnSync(process.execPath, ['--import', pathToFileURL(join(dir, 'fetch.mjs')).href, script], {
    encoding: 'utf8', env: { PATH: `${dir}${delimiter}${process.env.PATH}`, HOME: dir, ...env },
  });
  const urls = existsSync(join(dir, 'urls')) ? readFileSync(join(dir, 'urls'), 'utf8').trim().split('\n') : [];
  return { code: r.status, out: r.stdout, probed: urls.filter((u) => !u.startsWith('https://api.github.com')) };
}
const R2_WARNING = /^::warning title=R2 not checked::/m;

describe('STORY-099 bucket privacy check without R2 keys (ops/bucket-private.ts)', () => {
  it('STORY-099 AC8 checks both Backblaze buckets and says that R2 was not checked', () => {
    const r = run(b2);
    expect(r.probed).toEqual([expect.stringContaining('/documents-overflow/'), expect.stringContaining('/db-backups/')]);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(R2_WARNING);
    expect(r.out).toMatch(/^ok$/m);
  });

  it('STORY-099 AC8 with R2 set it checks all three and prints no warning', () => {
    const r = run({ ...b2, ...r2 });
    expect(r.probed).toHaveLength(3);
    expect(r.probed[0]).toContain('acct.r2.cloudflarestorage.com/fhr-documents/');
    expect(r).toMatchObject({ code: 0, out: 'ok\n' });
  });

  it('STORY-099 AC8 a public Backblaze bucket fails the run without R2', () => {
    const r = run(b2, { status: 200 });
    expect(r.code).toBe(1);
    expect(r.out).toContain('error:buckets_not_private:exposed=2,inconclusive=0');
  });

  it('STORY-099 AC8 half-set R2 settings are an error, not a skipped check', () => {
    const parts: Record<string, string>[] = [{ R2_ACCOUNT_ID: 'acct' }, { R2_USAGE_ACCESS_KEY_ID: 'rid' }, { R2_PUBLIC_BASE_URL: 'https://pub.example.test' }];
    for (const part of parts) {
      expect(run({ ...b2, ...part })).toMatchObject({ code: 1, out: 'error:config\n' });
    }
  });

  it('STORY-099 AC8 a missing Backblaze key is an error', () => {
    expect(run({ ...b2, B2_USAGE_KEY_ID: '' })).toMatchObject({ code: 1, out: 'error:config\n' });
  });

  it('STORY-099 AC8 a bucket that can not be listed fails the run, after it was still probed', () => {
    const r = run(b2, { listingFails: true });
    expect(r.probed).toHaveLength(2);
    expect(r.code).toBe(1);
    expect(r.out).toContain('error:listing_failed');
    expect(r.out).not.toMatch(/^ok$/m);
  });
});
