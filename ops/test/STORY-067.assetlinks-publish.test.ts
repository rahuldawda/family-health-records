// STORY-067 AC10: the web deploy publishes /.well-known/assetlinks.json and checks the live file. Reads the workflows, runs the writer and runs the check
// against made-up answers. No deploy and no network. The fingerprint is made up.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { RELEASE_PACKAGE_ID } from '../../apps/mobile/package-id.ts';
import { checkAssetlinks } from '../check-assetlinks.ts';
import { loadWorkflow, repoRoot, type Step } from './helpers/workflow.ts';

const NAME = 'ANDROID_APP_LINK_CERT_SHA256';
const FP = Array.from({ length: 32 }, () => 'AB').join(':');
const jobs = loadWorkflow('deploy-web.yml').doc.jobs!;
const build: Step[] = jobs['build']!.steps!;
const deploy: Step[] = jobs['deploy']!.steps!;
const at = (steps: Step[], marker: string) => {
  const i = steps.findIndex((s) => s.run?.includes(marker) || s.uses?.startsWith(marker));
  expect(i, marker).toBeGreaterThanOrEqual(0);
  return i;
};

const temps: string[] = [];
afterAll(() => temps.forEach((t) => rmSync(t, { recursive: true, force: true })));
function write(env: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'story067-al-'));
  temps.push(dir);
  const r = spawnSync(process.execPath, [resolve(repoRoot, 'apps/mobile/scripts/write-assetlinks.ts'), dir], { env: { PATH: process.env['PATH'] ?? '', ...env }, encoding: 'utf8' });
  const file = join(dir, '.well-known/assetlinks.json');
  return { ...r, written: existsSync(file), text: existsSync(file) ? readFileSync(file, 'utf8') : '' };
}

describe('STORY-067 AC10 deploy-web.yml publishes the App Link file', () => {
  it('STORY-067 AC10 the file is written into the build output before the upload, from the variables the release build uses', () => {
    const i = at(build, 'write-assetlinks.ts apps/web/dist');
    expect(i).toBeGreaterThan(at(build, 'pnpm --filter @fhr/web build'));
    expect(i).toBeLessThan(at(build, 'actions/upload-artifact@'));
    const prebuild = loadWorkflow('release.yml').doc.jobs!['build']!.steps!.find((s) => s.run?.includes('run prebuild:android'))!;
    for (const [mine, theirs] of [[NAME, NAME], ['EXPO_PUBLIC_WEB_ORIGIN', 'EXPO_PUBLIC_WEB_ORIGIN']] as const) expect(build[i]!.env?.[mine]).toBe(prebuild.env?.[theirs]);
    expect(build[i]!.env?.[NAME]).toBe(`\${{ vars.${NAME} }}`);
  });
  it('STORY-067 AC10 the hidden .well-known folder is not dropped on the way to Cloudflare', () => {
    expect(build[at(build, 'actions/upload-artifact@')]!['with']).toMatchObject({ 'include-hidden-files': true });
  });
  it('STORY-067 AC10 the live file is checked after the upload, with no token', () => {
    const i = at(deploy, 'node ops/check-assetlinks.ts dist/.well-known/assetlinks.json');
    expect(i).toBeGreaterThan(at(deploy, 'wrangler pages deploy'));
    expect(JSON.stringify(deploy[i]!.env)).not.toContain('secrets.');
    expect(deploy[i]!['continue-on-error'] ?? false).toBe(false);
  });
  it('STORY-067 AC10 the public test key fails the deploy (security AS1)', () => {
    const testKey = 'FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C';
    const r = write({ [NAME]: testKey, EXPO_PUBLIC_WEB_ORIGIN: 'https://fhr.example.test' });
    expect(r.status).not.toBe(0);
    expect(r.written).toBe(false);
    expect(r.stderr).toContain('public test key');
  });
  it('STORY-067 AC10 with the link off, a production deploy checks that the old file is gone', () => {
    const run = deploy[at(deploy, 'node ops/check-assetlinks.ts --off')]!.run!;
    expect(run.indexOf('!= "production"')).toBeLessThan(run.indexOf('--off'));
  });
  it('STORY-067 AC10 with the settings, the file names the release package id from the app config', () => {
    const r = write({ [NAME]: FP, EXPO_PUBLIC_WEB_ORIGIN: 'https://fhr.example.test' });
    expect(r.status, r.stderr).toBe(0);
    expect(JSON.parse(r.text)[0].target).toMatchObject({ package_name: RELEASE_PACKAGE_ID, sha256_cert_fingerprints: [FP] });
  });
  it('STORY-067 AC10 not set: nothing is written and the log says the link is off', () => {
    const r = write({});
    expect(r.status).toBe(0);
    expect(r.written).toBe(false);
    expect(r.stdout).toContain('App Link off');
  });
  it('STORY-067 AC10 a malformed fingerprint fails the deploy', () => {
    const r = write({ [NAME]: 'AB:CD', EXPO_PUBLIC_WEB_ORIGIN: 'https://fhr.example.test' });
    expect(r.status).not.toBe(0);
    expect(r.written).toBe(false);
    expect(r.stderr).toContain(NAME);
  });
});

describe('STORY-067 AC10 the live file check', () => {
  const expected = JSON.stringify([{ target: { package_name: 'org.example.family', sha256_cert_fingerprints: [FP] } }]);
  const answer = (body: string, status = 200, type = 'application/json') => async (url: string, init: { redirect: string }) => {
    expect(url).toBe('https://fhr.example.test/.well-known/assetlinks.json');
    expect(init.redirect).toBe('manual');
    return new Response(body, { status, headers: { 'content-type': type } });
  };
  const check = (fetchImpl: Parameters<typeof checkAssetlinks>[0]['fetchImpl'], tries = 1) => checkAssetlinks({ origin: 'https://fhr.example.test', expected, fetchImpl, tries, waitMs: 0 });

  it('STORY-067 AC10 the built file, served as JSON, passes', async () => {
    expect(await check(answer(expected, 200, 'application/json; charset=utf-8'))).toBeNull();
  });
  it.each([
    ['the app page served for a missing file', answer('<!doctype html>', 200, 'text/html; charset=utf-8'), 'text/html'],
    ['a redirect', answer('', 308), 'redirect'],
    ['not found', answer('', 404), '404'],
    ['another fingerprint', answer(expected.replace('AB', 'CD')), 'differ'],
    ['broken JSON', answer('{'), 'not JSON'],
    ['no network', async () => { throw new TypeError('x'); }, 'could not be fetched'],
  ])('STORY-067 AC10 %s fails', async (_n, fetchImpl, says) => {
    expect(await check(fetchImpl)).toContain(says);
  });
  it('STORY-067 AC10 a new deploy that is not served yet is tried again', async () => {
    let calls = 0;
    expect(await check(async (url, init) => (++calls < 3 ? answer('', 404)(url, init) : answer(expected)(url, init)), 4)).toBeNull();
    expect(calls).toBe(3);
  });
  it('STORY-067 AC10 an origin that is not https is refused', async () => {
    expect(await checkAssetlinks({ origin: 'http://fhr.example.test', expected })).toContain('https');
  });
});

describe('STORY-067 AC10 with the App Link off, no earlier file stays live', () => {
  const check = (body: string, status = 200, type = 'application/json') =>
    checkAssetlinks({ origin: 'https://fhr.example.test', expected: null, tries: 1, fetchImpl: async () => new Response(body, { status, headers: { 'content-type': type } }) });

  it.each([
    ['not found', '', 404, 'text/plain'],
    ['the app page', '<!doctype html><title>x</title>', 200, 'text/html; charset=utf-8'],
  ] as const)('STORY-067 AC10 %s is fine', async (_n, body, status, type) => {
    expect(await check(body, status, type)).toBeNull();
  });
  it.each([
    ['the old file', '[{"relation":[]}]', 200, 'application/json', 'still served'],
    ['the old file with a wrong content type', '[]', 200, 'text/html', 'still served'],
    ['an error answer', '', 500, 'text/plain', '500'],
    ['a redirect', '', 308, 'text/plain', '308'],
  ] as const)('STORY-067 AC10 %s fails', async (_n, body, status, type, says) => {
    expect(await check(body, status, type)).toContain(says);
  });
});
