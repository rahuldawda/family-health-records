// STORY-082 (a purged file really leaves storage): Backblaze keeps a deleted file as a hidden version unless the bucket's lifecycle
// rule removes it (security OV1, 23 Dec 2026). The daily check warns when a hidden version of documents-overflow is older than 3 days.
// The real script is run with a fake `aws` on PATH; no network.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadWorkflow, type Step } from './helpers/workflow.ts';

const script = resolve(import.meta.dirname, '../hidden-versions.ts');
const KEY = '3f2b9c1e-0000-4000-8000-canarycanary';
const DAY = 86_400_000;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
const version = (days: number, latest: boolean, key = KEY) => ({ Key: key, LastModified: ago(days), Size: 1234, IsLatest: latest });
const marker = (days: number, latest = true, key = KEY) => ({ Key: key, LastModified: ago(days), IsLatest: latest });

function run(listing: unknown, o: { env?: Record<string, string>; fail?: boolean } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-hidden-'));
  writeFileSync(join(dir, 'listing.json'), listing === '' ? '' : JSON.stringify(listing));
  writeFileSync(join(dir, 'aws'), `#!/usr/bin/env bash\necho "$*" >> "${dir}/calls"\n${o.fail ? 'echo "denied for key id canary" >&2; exit 1' : `cat "${dir}/listing.json"`}\n`);
  chmodSync(join(dir, 'aws'), 0o755);
  const r = spawnSync(process.execPath, [script], {
    encoding: 'utf8',
    env: { PATH: `${dir}${delimiter}${process.env.PATH}`, HOME: dir, B2_S3_ENDPOINT: 'https://s3.eu-central-003.backblazeb2.com', B2_USAGE_KEY_ID: 'id', B2_USAGE_APPLICATION_KEY: 'secret', ...o.env },
  });
  return { code: r.status, out: r.stdout + r.stderr, dir };
}
const ok = { code: 0, out: 'ok\n' };
const warn = { code: 1, out: 'warning:hidden_versions\n' };

describe('STORY-082 hidden versions in documents-overflow (ops/hidden-versions.ts)', () => {
  it('STORY-082 an empty bucket and a bucket of live files are fine', () => {
    expect(run('')).toMatchObject(ok);
    expect(run({ Versions: [version(400, true)] })).toMatchObject(ok);
  });

  it('STORY-082 a file deleted 4 days ago whose version is still there warns, with the fixed word only', () => {
    const r = run({ Versions: [version(40, false)], DeleteMarkers: [marker(4)] });
    expect(r).toMatchObject(warn);
    expect(r.out).not.toContain('canary');
  });

  it('STORY-082 the age counts from when the file was hidden, not from when it was uploaded', () => {
    expect(run({ Versions: [version(400, false)], DeleteMarkers: [marker(2)] })).toMatchObject(ok);
  });

  it('STORY-082 an older version replaced by a newer upload more than 3 days ago warns; replaced yesterday does not', () => {
    expect(run({ Versions: [version(5, true), version(30, false)] })).toMatchObject(warn);
    expect(run({ Versions: [version(1, true), version(30, false)] })).toMatchObject(ok);
  });

  it('STORY-082 a delete marker with no version left behind is fine (the file is gone)', () => {
    expect(run({ Versions: null, DeleteMarkers: [marker(30)] })).toMatchObject(ok);
  });

  it('STORY-082 a hidden version with no delete marker in the listing warns (hiding time unknown)', () => {
    expect(run({ Versions: [version(83, false)] })).toMatchObject(warn);
  });

  it('STORY-082 a delete marker without a time warns', () => {
    expect(run({ Versions: [version(83, false)], DeleteMarkers: [{ Key: KEY, IsLatest: true }] })).toMatchObject(warn);
  });

  it('STORY-082 a delete marker in the same second as the upload warns', () => {
    const at = ago(83);
    expect(run({ Versions: [{ ...version(83, false), LastModified: at }], DeleteMarkers: [{ Key: KEY, LastModified: at, IsLatest: true }] })).toMatchObject(warn);
  });

  it('STORY-082 it lists all versions of documents-overflow, or the bucket the variable names', () => {
    for (const [env, bucket] of [[{}, 'documents-overflow'], [{ B2_DOCS_BUCKET: 'x-documents-overflow' }, 'x-documents-overflow']] as const) {
      const r = run('', { env });
      const calls = spawnSync('cat', [join(r.dir, 'calls')], { encoding: 'utf8' }).stdout;
      expect(calls).toContain(`s3api list-object-versions --bucket ${bucket} `);
    }
  });

  it('STORY-082 a listing that fails or a missing key is an error, never "ok", and prints no detail', () => {
    expect(run('', { fail: true })).toMatchObject({ code: 1, out: 'error:measurement_failed\n' });
    expect(run('', { env: { B2_USAGE_KEY_ID: '' } })).toMatchObject({ code: 1, out: 'error:config\n' });
  });
});

describe('STORY-082 the daily workflow runs the hidden-version check (usage.yml)', () => {
  const job = () => loadWorkflow('usage.yml').doc.jobs!['usage']!;
  const step = (re: RegExp): Step => job().steps!.find((s) => re.test(s.run ?? ''))!;

  it('STORY-082 it runs although the R2 usage check is off, and after a failed usage step', () => {
    expect(job().if).not.toMatch(/R2_/);
    const s = step(/node\s+ops\/hidden-versions\.ts/);
    expect(s.if).toBe('${{ !cancelled() }}');
    expect(Object.keys(s.env ?? {}).sort()).toEqual(['B2_DOCS_BUCKET', 'B2_REGION', 'B2_S3_ENDPOINT', 'B2_USAGE_APPLICATION_KEY', 'B2_USAGE_KEY_ID']);
  });

  it('STORY-082 the storage-size step and the usage heartbeat still wait for R2_ACCOUNT_ID, and a warning says so', () => {
    for (const re of [/ops\/usage\.ts/, /ops\/heartbeat\.ts/]) expect(step(re).if).toMatch(/vars\.R2_ACCOUNT_ID != ''/);
    expect(step(/::warning title=Storage sizes not checked::/).if).toBe("vars.R2_ACCOUNT_ID == ''");
  });

  it('STORY-099 AC8 the bucket privacy step runs without R2 and after a failed step', () => {
    expect(step(/node\s+ops\/bucket-private\.ts/).if).toBe('${{ !cancelled() }}');
  });
});
