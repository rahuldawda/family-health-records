// STORY-067 AC10 (security AL1): when the App Link fingerprint is set, a release whose signing certificate differs from it stops. Reads release.yml and
// runs the signing job's comparison step with a made-up apksigner; it does not run a release. The fingerprints are made-up values.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadWorkflow, type Step } from './helpers/workflow.ts';

const NAME = 'ANDROID_APP_LINK_CERT_SHA256';
const jobs = loadWorkflow('release.yml').doc.jobs!;
const signSteps: Step[] = jobs['sign']!.steps!;
const at = signSteps.findIndex((s) => s.env?.[NAME] !== undefined);
const step = signSteps[at]!;

const RELEASE = 'ab'.repeat(32);
const TEST_KEY = 'cd'.repeat(32);
/** The form keytool prints and the app config takes: AA:BB:... */
const colons = (hex: string) => hex.toUpperCase().match(/../g)!.join(':');

const temps: string[] = [];
afterAll(() => temps.forEach((t) => rmSync(t, { recursive: true, force: true })));
function run(value: string, o: { signed?: string } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'story067-'));
  temps.push(dir);
  const fake = join(dir, 'apksigner');
  writeFileSync(fake, `#!/bin/sh
for last; do :; done
case "$last" in *unsigned.apk) d=${TEST_KEY} ;; release/family-health-records-1.2.3.apk) d=${o.signed ?? RELEASE} ;; *) exit 9 ;; esac
[ -z "$d" ] || echo "Signer #1 certificate SHA-256 digest: $d"
`);
  chmodSync(fake, 0o755);
  return spawnSync('bash', ['-c', step.run!], { cwd: dir, env: { PATH: `${dir}:${process.env['PATH']}`, VERSION: '1.2.3', [NAME]: value }, encoding: 'utf8' });
}

describe('STORY-067 AC10 release.yml checks the App Link fingerprint against the signing certificate', () => {
  it('STORY-067 AC10 project generation gets the fingerprint from the repository variable the signing job compares', () => {
    const prebuild = jobs['build']!.steps!.find((s) => s.run?.includes('run prebuild:android'))!;
    expect(prebuild.env?.[NAME]).toBe(`\${{ vars.${NAME} }}`);
    expect(step.env?.[NAME]).toBe(`\${{ vars.${NAME} }}`);
  });
  it('STORY-067 AC10 the comparison runs after signing and before the APK leaves the job, and cannot be skipped', () => {
    expect(at).toBeGreaterThan(signSteps.findIndex((s) => s.run?.includes('apksigner sign ')));
    expect(at).toBeLessThan(signSteps.findIndex((s) => s.uses?.startsWith('actions/upload-artifact@')));
    expect(step.if).toBeUndefined();
    expect(step['continue-on-error'] ?? false).toBe(false);
  });
  it('STORY-067 AC10 not set: nothing is compared', () => {
    expect(run('').status).toBe(0);
  });
  it.each([
    ['as keytool prints it', colons(RELEASE)],
    ['lower case without colons', RELEASE],
    ['beside a second one for a planned key change', `${colons('12'.repeat(32))}, ${colons(RELEASE)}`],
  ])('STORY-067 AC10 the signing certificate, %s, passes', (_n, value) => {
    expect(run(value).status).toBe(0);
  });
  it.each([
    ['another certificate', colons('12'.repeat(32))],
    ['the public test key', colons(TEST_KEY)],
    ['the public test key beside the right one', `${colons(RELEASE)},${colons(TEST_KEY)}`],
    ['the public test key on a second line', `${colons(RELEASE)},\n${colons(TEST_KEY)}`],
    ['a pattern', '*'],
    ['only spaces', '  '],
  ])('STORY-067 AC10 %s fails the job', (_n, value) => {
    const r = run(value);
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('::error');
  });
  it('STORY-067 AC10 a certificate that cannot be read fails the job', () => {
    expect(run(colons(RELEASE), { signed: '' }).status).toBe(1);
  });
});
