// STORY-089 AC1 and AC2 (ADR-009): the release APK is signed only in environment `production`, verified, checksummed and left as a draft;
// CI never sees the release key. These read the workflow files; they do not run a release. Owned by qa-lead.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { envName, loadWorkflow, repoRoot, triggers, type Job, type Step } from './helpers/workflow.ts';

const SECRETS = ['ANDROID_KEYSTORE_BASE64', 'ANDROID_KEYSTORE_PASSWORD', 'ANDROID_KEY_ALIAS', 'ANDROID_KEY_PASSWORD'];
const workflows = readdirSync(resolve(repoRoot, '.github/workflows')).filter((f) => /\.ya?ml$/.test(f));

const release = () => loadWorkflow('release.yml').doc;
const jobEntries = (file: string): [string, Job][] => Object.entries(loadWorkflow(file).doc.jobs ?? {});
const stepsOf = (job: Job | undefined): Step[] => job?.steps ?? [];
/** Script lines with continuations joined and comments dropped, so a commented-out command does not count. */
const lines = (run: string | undefined): string[] =>
  (run ?? '').replace(/\\\n\s*/g, ' ').split('\n').map((l) => l.trim()).filter((l) => l !== '' && !l.startsWith('#'));
const jobLines = (job: Job | undefined): string[] => stepsOf(job).flatMap((s) => lines(s.run));
const needs = (job: Job | undefined): string[] => [job?.['needs'] ?? []].flat() as string[];

function signingJob(): [string, Job] {
  const found = jobEntries('release.yml').filter(([, j]) => envName(j) === 'production');
  expect(found.map(([n]) => n), 'exactly one job in environment production').toHaveLength(1);
  return found[0]!;
}

/** The `apksigner sign` command of the signing job, where it is, and the APK it writes. */
function signature() {
  const steps = stepsOf(signingJob()[1]);
  const at = steps.findIndex((s) => lines(s.run).some((l) => l.startsWith('apksigner sign ')));
  expect(at, 'a step that runs apksigner sign').toBeGreaterThanOrEqual(0);
  const command = lines(steps[at]!.run).find((l) => l.startsWith('apksigner sign '))!;
  const out = /--out "([^"]+)"/.exec(command)?.[1];
  expect(out, 'apksigner sign writes a named APK with --out').toBeTruthy();
  return { steps, at, step: steps[at]!, command, out: out! };
}

describe('STORY-089 AC1 release.yml builds, signs, verifies and drafts', () => {
  it('STORY-089 AC1 only the job in environment production can read the four signing secrets, and it reads all four', () => {
    const [name, job] = signingJob();
    for (const secret of SECRETS) {
      expect(JSON.stringify(job), `${name} reads ${secret}`).toContain(`secrets.${secret}`);
    }
    const others = { ...release(), jobs: Object.fromEntries(jobEntries('release.yml').filter(([n]) => n !== name)) };
    expect(JSON.stringify(others)).not.toMatch(/ANDROID_KEY[A-Z0-9_]*\s*\}\}|secrets\.ANDROID_|secrets\s*\[|toJSON\(\s*secrets|"secrets":"inherit"/);
  });

  it('STORY-089 AC1 builds the release APK and signs that build with the key from the secrets', () => {
    expect(Object.keys(triggers(release())), 'started by hand only').toEqual(['workflow_dispatch']);
    const builders = jobEntries('release.yml').filter(([, j]) => jobLines(j).some((l) => /gradlew\b.*\bassembleRelease\b/.test(l)));
    expect(builders, 'one job runs gradlew assembleRelease').toHaveLength(1);
    expect(needs(signingJob()[1])).toContain(builders[0]![0]);
    const { step, command } = signature();
    const env = step.env ?? {};
    const fromSecret = (secret: string) => Object.keys(env).find((k) => env[k]!.replace(/\s/g, '') === `\${{secrets.${secret}}}`);
    const [b64, storePass, alias, keyPass] = SECRETS.map(fromSecret);
    expect(lines(step.run).some((l) => l.includes(`"\${${b64}}"`) && /base64 (-d|--decode)/.test(l)), 'the keystore is decoded from the secret').toBe(true);
    expect(command).toContain(`--ks-key-alias "\${${alias}}"`);
    expect(command).toContain(`--ks-pass env:${storePass} `);
    expect(command).toContain(`--key-pass env:${keyPass} `);
  });

  it('STORY-089 AC1 verifies the signed APK with apksigner verify, and a failure or a debug certificate stops the release', () => {
    const [, job] = signingJob();
    const { steps, at, out } = signature();
    const vat = steps.findIndex((s, i) => i >= at && lines(s.run).some((l) => l.startsWith('apksigner verify ')));
    expect(vat, 'apksigner verify after signing').toBeGreaterThanOrEqual(0);
    const verify = steps[vat]!;
    const script = lines(verify.run);
    const apkVar = script.map((l) => /^(\w+)="([^"]+)"$/.exec(l)).find((m) => m?.[2] === out)?.[1];
    const line = script.find((l) => l.startsWith('apksigner verify '))!;
    expect(apkVar ? line.includes(`"\${${apkVar}}"`) : line.includes(`"${out}"`), `verifies ${out}`).toBe(true);
    expect(line, 'the exit status is not swallowed').not.toMatch(/\|\||;\s*true|&\s*$/);
    expect(script[0]).toMatch(/^set -[a-z]*e/);
    expect(script.some((l) => /^if grep .*Android Debug.*exit 1/.test(l)), 'refuses the public debug certificate').toBe(true);
    for (const s of steps.slice(at, vat + 1)) expect(s['continue-on-error'] ?? false).toBe(false);
    expect(verify.if, 'the verify step always runs after a successful signing').toBeUndefined();
    expect(job['continue-on-error'] ?? false).toBe(false);
    const upload = steps.findIndex((s) => s.uses?.startsWith('actions/upload-artifact@'));
    expect(upload, 'the APK leaves the job only after it is verified').toBeGreaterThan(vat);
    expect(steps[upload]!.if).toBeUndefined();
  });

  it('STORY-089 AC1 writes SHA256SUMS for the signed APK and hands both to the draft release', () => {
    const [signName, job] = signingJob();
    const { steps, at, out } = signature();
    const dir = out.slice(0, out.lastIndexOf('/'));
    const file = out.slice(out.lastIndexOf('/') + 1);
    const sums = steps.slice(at).flatMap((s) => lines(s.run)).find((l) => /sha256sum [^|]*> SHA256SUMS\b/.test(l));
    expect(sums, 'sha256sum ... > SHA256SUMS after signing').toBeTruthy();
    expect(sums).toContain(`cd ${dir} && sha256sum "${file}" > SHA256SUMS`);
    const up = stepsOf(job).find((s) => s.uses?.startsWith('actions/upload-artifact@'))!['with'] as Record<string, string>;
    expect(up['path']!.replace(/\/$/, '')).toBe(dir);

    const drafts = jobEntries('release.yml').filter(([, j]) => jobLines(j).some((l) => l.startsWith('gh release create ')));
    expect(drafts).toHaveLength(1);
    const draft = drafts[0]![1];
    expect(needs(draft)).toContain(signName);
    const down = stepsOf(draft).find((s) => s.uses?.startsWith('actions/download-artifact@'))!['with'] as Record<string, string>;
    expect(down['name']!.replace('needs.build.outputs.version', 'V')).toBe(up['name']!.replace('needs.build.outputs.version', 'V'));
    const create = jobLines(draft).find((l) => l.startsWith('gh release create '))!;
    expect(create.split(/\s+/), 'attaches every downloaded file, not a subset').toContain(`${down['path']}/*`);
  });

  it('STORY-089 AC1 leaves a draft release and nothing publishes it', () => {
    const all = jobEntries('release.yml').flatMap(([, j]) => jobLines(j));
    const gh = all.filter((l) => /\bgh (release|api)\b/.test(l));
    expect(gh, 'one gh release call').toHaveLength(1);
    expect(gh[0]).toMatch(/^gh release create /);
    expect(gh[0]).toMatch(/ --draft(?=\s|$)/);
    expect(gh[0]).not.toMatch(/--draft=false/);
    const uses = jobEntries('release.yml').flatMap(([, j]) => stepsOf(j).map((s) => s.uses ?? ''));
    expect(uses.filter((u) => /release|github-script/i.test(u)), 'no other action that could publish').toEqual([]);
  });
});

describe('STORY-089 AC2 CI signs with a throw-away key and never touches the release key', () => {
  const others = workflows.filter((f) => f !== 'release.yml');

  it('STORY-089 AC2 no workflow except release.yml uses environment production or a signing secret', () => {
    expect(others).toContain('ci.yml');
    for (const file of others) {
      for (const [name, job] of jobEntries(file)) {
        const builds = jobLines(job).some((l) => /assemble\w*Release|apksigner|expo run:android|prebuild:android/.test(l));
        // deploy workflows use `production` for the backend; no job that touches an APK may
        if (builds) expect(envName(job), `${file} ${name}`).toBeUndefined();
        if (builds) expect(JSON.stringify(job), `${file} ${name}`).not.toMatch(/secrets\.|secrets\s*\[|"secrets":"inherit"/);
      }
      expect(loadWorkflow(file).text, file).not.toMatch(/secrets\.ANDROID_|secrets\s*\[\s*['"]ANDROID_|toJSON\(\s*secrets/);
    }
  });

  it('STORY-089 AC2 any signing in CI uses a key generated in the same step, never one from a secret', () => {
    const builders = jobEntries('ci.yml').filter(([, j]) => jobLines(j).some((l) => /gradlew\b.*\bassembleRelease\b/.test(l)));
    expect(builders.length, 'ci.yml builds an APK').toBeGreaterThanOrEqual(1);
    let signed = 0;
    for (const file of others) {
      for (const [name, job] of jobEntries(file)) {
        for (const step of stepsOf(job)) {
          const script = lines(step.run);
          for (const command of script.filter((l) => /\b(apksigner sign|jarsigner)\b/.test(l))) {
            signed += 1;
            const at = `${file} ${name}`;
            expect(command, at).toMatch(/^apksigner sign --ks "\$\{ks\}" --ks-pass pass:ci-only-pass /);
            expect(script.filter((l) => /^ks=/.test(l)), at).toEqual(['ks="${RUNNER_TEMP}/ci-only.keystore"']);
            expect(script.some((l) => l.startsWith('keytool -genkeypair -keystore "${ks}" ')), `${at} generates the key`).toBe(true);
          }
        }
      }
    }
    expect(signed, 'CI has a CI-only signing step').toBeGreaterThanOrEqual(1);
  });

  it('STORY-089 AC2 no release key can reach a CI build by another route', () => {
    for (const file of others) expect(loadWorkflow(file).text, file).not.toMatch(/android\.injected\.signing|MYAPP_UPLOAD_|release\.keystore/);
    const keys = execFileSync('git', ['ls-files', '*.keystore', '*.jks', '*.p12', '*.pfx', '*.pepk'], { cwd: repoRoot, encoding: 'utf8' });
    expect(keys.trim(), 'no key file is committed').toBe('');
  });
});
