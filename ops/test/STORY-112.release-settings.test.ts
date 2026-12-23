// STORY-112 AC1 to AC6: the release builds carry the settings the app needs, and a release that lacks one stops.
// Reads the workflow files and runs the check scripts on small made-up build folders and test reports. It does not run a release.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadWorkflow, repoRoot, triggers, type Job, type Step } from './helpers/workflow.ts';

const jobsOf = (file: string): Record<string, Job> => loadWorkflow(file).doc.jobs ?? {};
const buildSteps = (file: string): Step[] => jobsOf(file)['build']!.steps ?? [];
const stepWith = (file: string, marker: string): Step => {
  const found = buildSteps(file).filter((s) => s.run?.includes(marker));
  expect(found, `${file}: one step runs "${marker}"`).toHaveLength(1);
  return found[0]!;
};
const indexOfStep = (file: string, marker: string): number => {
  stepWith(file, marker);
  return buildSteps(file).findIndex((s) => s.run?.includes(marker));
};
const node = (args: string[], env: Record<string, string> = {}) =>
  spawnSync(process.execPath, args.map((a, i) => (i === 0 ? resolve(repoRoot, a) : a)), { env: { PATH: process.env['PATH'] ?? '', ...env }, encoding: 'utf8' });

const temps: string[] = [];
afterAll(() => temps.forEach((t) => rmSync(t, { recursive: true, force: true })));
const folder = (files: Record<string, string>): string => {
  const root = mkdtempSync(join(tmpdir(), 'story112-'));
  temps.push(root);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  }
  return root;
};

const CONTACT = ['PRIVACY_CONTACT_NAME', 'PRIVACY_CONTACT_EMAIL'];
const NATIVE_BUILD = ['run prebuild:android', 'gradlew assembleRelease'];

describe('STORY-112 AC1 Google sign-in on Android', () => {
  it('STORY-112 AC1 project generation and Gradle both get the Google web client ID from the variable the web deploy uses', () => {
    for (const marker of NATIVE_BUILD) {
      expect(stepWith('release.yml', marker).env?.['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID'], marker).toBe('${{ vars.GOOGLE_WEB_CLIENT_ID }}');
    }
    expect(stepWith('deploy-web.yml', 'pnpm --filter @fhr/web build').env?.['VITE_GOOGLE_WEB_CLIENT_ID']).toBe('${{ vars.GOOGLE_WEB_CLIENT_ID }}');
  });
});

describe('STORY-112 AC2 the privacy contact reaches the build', () => {
  it('STORY-112 AC2 release.yml and deploy-web.yml pass the contact name and email to the build', () => {
    for (const key of CONTACT) {
      for (const marker of NATIVE_BUILD) expect(stepWith('release.yml', marker).env?.[`EXPO_PUBLIC_${key}`], `${marker} ${key}`).toBe(`\${{ secrets.${key} }}`);
      expect(stepWith('deploy-web.yml', 'pnpm --filter @fhr/web build').env?.[`VITE_${key}`], key).toBe(`\${{ secrets.${key} }}`);
    }
  });
});

describe('STORY-112 AC3 a missing setting stops the run before building', () => {
  const cases = [
    { file: 'release.yml', target: 'mobile', first: 'run prebuild:android' },
    { file: 'deploy-web.yml', target: 'web', first: 'pnpm --filter @fhr/web build' },
  ];
  for (const { file, target, first } of cases) {
    it(`STORY-112 AC3 ${file} checks the values before it builds, and empty or blank values are all named with no value printed`, () => {
      const check = `check-build-values.mjs ${target}`;
      expect(indexOfStep(file, check)).toBeLessThan(indexOfStep(file, first));
      const step = stepWith(file, check);
      expect(step.if, 'the check is never skipped').toBeUndefined();
      expect(step['continue-on-error']).toBeUndefined();
      const names = Object.keys(step.env ?? {});
      expect(names.length).toBeGreaterThan(0);
      for (const blank of ['', '   ']) {
        const out = node(['scripts/ci/check-build-values.mjs', target], Object.fromEntries(names.map((n) => [n, blank])));
        expect(out.status).toBe(1);
        for (const n of names) expect(out.stderr, n).toContain(n);
      }
      const values = Object.fromEntries(names.map((n) => [n, 'zz-secret-value@zz-domain.org']));
      const out = node(['scripts/ci/check-build-values.mjs', target], { ...values, [names[0]!]: '' });
      expect(out.status).toBe(1);
      expect(out.stdout + out.stderr).not.toContain('zz-secret-value');
    });
  }

  it('STORY-112 AC3 a web deploy with no Pages project or account is stopped and named, not skipped', () => {
    expect(jobsOf('deploy-web.yml')['build']!.if, 'a skipped job names nothing').not.toContain('vars.');
    const env = stepWith('deploy-web.yml', 'check-build-values.mjs web').env ?? {};
    expect(env['PAGES_PROJECT_NAME']).toBe('${{ vars.PAGES_PROJECT_NAME }}');
    expect(env['CLOUDFLARE_ACCOUNT_ID']).toBe('${{ vars.CLOUDFLARE_ACCOUNT_ID }}');
  });
});

describe('STORY-112 AC4 the built APK holds the configured Google client', () => {
  const ID = '123456789012-madeupclientforthetest.apps.googleusercontent.com';
  const STANDIN = 'fhr-standin-client';
  const BUNDLE = 'assets/index.android.bundle';
  const scan = (files: Record<string, string>, env: Record<string, string> = { THE_ID: ID }) =>
    node(['scripts/ci/check-release-artefacts.mjs', '--dir', folder(files), '--google-client-id-env', 'THE_ID'], env);
  const said = (r: ReturnType<typeof scan>) => r.stdout + r.stderr;

  it('STORY-112 AC4 passes when the app code holds the configured client ID', () => {
    const r = scan({ [BUNDLE]: `\x00\x01abc${ID}def\x00`, 'classes.dex': 'x' });
    expect(said(r)).toContain('Google client ID');
    expect(r.status).toBe(0);
  });

  it('STORY-112 AC4 fails when the app code does not hold it, even if another file does', () => {
    const cases: Record<string, string>[] = [{ [BUNDLE]: 'nothing here' }, { [BUNDLE]: 'nothing', 'res/raw/other.txt': ID }, { 'classes.dex': ID }];
    for (const files of cases) {
      const r = scan(files);
      expect(r.status, Object.keys(files).join()).toBe(1);
      expect(said(r)).not.toContain(ID);
    }
  });

  it('STORY-112 AC4 fails when any file holds the CI stand-in client, also beside the right one', () => {
    const cases: Record<string, string>[] = [{ [BUNDLE]: `${ID} ${STANDIN}` }, { [BUNDLE]: ID, 'res/raw/x.json': STANDIN }];
    for (const files of cases) {
      const r = scan(files);
      expect(r.status).toBe(1);
      expect(said(r)).toContain('stand-in');
      expect(said(r)).not.toContain(ID);
    }
    expect(scan({ [BUNDLE]: STANDIN }, { THE_ID: STANDIN }).status, 'the stand-in configured as the client').toBe(1);
  });

  it('STORY-112 AC4 an unset or blank client ID is an error, never a pass', () => {
    for (const env of [{}, { THE_ID: '' }, { THE_ID: '  ' }] as Record<string, string>[]) {
      const r = scan({ [BUNDLE]: ID }, env);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('THE_ID');
    }
  });

  it('STORY-112 AC4 release.yml runs that check on the built APK with the configured variable, before the APK is handed to signing', () => {
    const step = stepWith('release.yml', 'check-release-artefacts.mjs');
    expect(step.env?.['EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID']).toBe('${{ vars.GOOGLE_WEB_CLIENT_ID }}');
    expect(step.run).toMatch(/check-release-artefacts\.mjs --apk "\$\{APK_PATH\}" --google-client-id-env EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID\n/);
    expect(step.run).toMatch(/^set -[a-z]*e/);
    expect(step.if).toBeUndefined();
    expect(step['continue-on-error']).toBeUndefined();
    expect(indexOfStep('release.yml', 'check-release-artefacts.mjs')).toBeLessThan(indexOfStep('release.yml', 'handover/unsigned.apk'));
  });
});

describe('STORY-112 AC5 the release gates run, and a failed or skipped check stops the release', () => {
  const FILES = ['test/STORY-091.release-texts.test.ts', 'test/STORY-091.release-signoffs.test.ts', 'test/STORY-111.install-guide.test.ts'];
  const MARKER = 'STORY-091 [release only: set FHR_RELEASE_GATES=1] placeholder gates are skipped here so PR CI does not wait on owner data';
  type Result = { title: string; status: string };
  const report = (change: Record<string, Result[] | undefined> = {}) => ({
    testResults: FILES.flatMap((f) => {
      const results = f in change ? change[f] : [{ title: `a gate in ${f}`, status: 'passed' }];
      return results ? [{ name: `/w/ops/${f}`, status: 'passed', assertionResults: results }] : [];
    }),
  });
  const judge = (r: unknown, exit = 0) => node(['scripts/ci/run-release-gates.mjs', '--report', join(folder({ 'r.json': JSON.stringify(r) }), 'r.json'), '--exit', String(exit), ...FILES]);

  it('STORY-112 AC5 passes when every named file ran and everything passed; the one note that is skipped by design is allowed', () => {
    expect(judge(report()).status).toBe(0);
    expect(judge(report({ [FILES[0]!]: [{ title: 'a', status: 'passed' }, { title: MARKER, status: 'skipped' }] })).status).toBe(0);
  });

  it('STORY-112 AC5 fails on a failed, skipped, pending or todo check, a file that did not run, or a file with nothing passed', () => {
    const f = FILES[2]!;
    for (const status of ['failed', 'skipped', 'pending', 'todo']) {
      const r = judge(report({ [f]: [{ title: 'a', status: 'passed' }, { title: 'the sneaky one', status }] }));
      expect(r.status, status).toBe(1);
      expect(r.stderr).toContain('the sneaky one');
    }
    for (const change of [{ [f]: undefined }, { [f]: [] }, { [FILES[0]!]: [{ title: MARKER, status: 'skipped' }] }]) {
      const r = judge(report(change));
      expect(r.status).toBe(1);
      expect(r.stderr).toContain('STORY-');
    }
    expect(judge(report(), 1).status, 'vitest itself failed').toBe(1);
    expect(judge({}).status).toBe(1);
  });

  it('STORY-112 AC5 release.yml runs the three files through that judge with FHR_RELEASE_GATES=1, and a production web deploy does too', () => {
    const release = stepWith('release.yml', 'run-release-gates.mjs');
    expect(release.env?.['FHR_RELEASE_GATES']).toBe('1');
    for (const f of FILES) expect(release.run).toContain(` ${f}`);
    expect(release.if).toBeUndefined();
    expect(release['continue-on-error']).toBeUndefined();
    const web = stepWith('deploy-web.yml', 'run-release-gates.mjs');
    expect(web.env?.['FHR_RELEASE_GATES']).toBe('1');
    for (const f of FILES.slice(0, 2)) expect(web.run).toContain(` ${f}`);
  });

  it('STORY-112 AC5 nothing is signed and no draft is made unless that job passed', () => {
    const jobs = jobsOf('release.yml');
    expect([jobs['sign']!['needs']].flat()).toContain('build');
    expect([jobs['draft-release']!['needs']].flat()).toContain('sign');
    for (const job of Object.values(jobs)) expect(String(job.if ?? '')).not.toMatch(/always\(\)|failure\(\)|cancelled\(\)/);
  });
});

describe('STORY-112 AC6 pull requests are unchanged', () => {
  it('STORY-112 AC6 no pull request workflow turns the release gates on or reads an owner setting', () => {
    const files = readdirSync(resolve(repoRoot, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f));
    const onPullRequest = files.filter((f) => 'pull_request' in triggers(loadWorkflow(f).doc));
    expect(onPullRequest).toContain('ci.yml');
    for (const f of onPullRequest) expect(loadWorkflow(f).text, f).not.toMatch(/FHR_RELEASE_GATES\s*[:=]|\$\{\{[^}]*\b(vars|secrets)\./);
  });
});
