// S5-A5 merge gates 1 to 4 as CI steps (ADR-010 status line): the checks only count if the workflow runs them, in the right order, and nothing lets a failure pass. This reads .github/workflows/ci.yml, the
// android-build and android-part jobs, which the required check `android` needs: (1) check-pdfium-lock and verify-pdfium run BEFORE the app is built; (2) check-apk-pdfium runs AFTER the release APK is built and on that APK; (3) the engine self-test on the emulator
// runs, its report is uploaded as an artefact, and check-engines-report runs on it WITHOUT --allow-provisional; (4) none of these steps has continue-on-error, none is skipped by an `if` that can be false on
// a change to the module; and the node tests of these scripts are in the `node --test` step. Contract: docs/testing/s5/S5-A5.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(import.meta.dirname, '../..');
const yml = readFileSync(resolve(ROOT, '.github/workflows/ci.yml'), 'utf8');
const job = (name) => { const m = new RegExp(`\\n  ${name}:\\n([\\s\\S]*?)(?=\\n  [A-Za-z0-9_-]+:\\n|$)`).exec(yml); assert.ok(m, `job ${name} not found`); return m[1]; };
/** the steps of a job as text blocks, in order */
const steps = (text) => text.split(/\n {6}- (?=name:|uses:|run:|id:|if:)/).slice(1).map((s) => `- ${s}`);
const android = [...steps(job('android-build')), ...steps(job('android-part'))];
const at = (re) => android.findIndex((s) => re.test(s));
const BUILD = /gradlew|assembleRelease|expo run:android|expo prebuild|eas build/;

test('the android job exists and has steps to check', () => { assert.ok(android.length > 8); });

test('gate 4 and gate 1: the lock check and the archive verification run before the app is built', () => {
  const lock = at(/scripts\/ci\/check-pdfium-lock\.mjs/); const verify = at(/scripts\/ci\/verify-pdfium\.mjs/); const build = at(BUILD);
  assert.ok(lock >= 0, 'check-pdfium-lock step'); assert.ok(verify >= 0, 'verify-pdfium step'); assert.ok(build >= 0, 'a build step');
  assert.ok(lock < build && verify < build, 'both come before the first build step');
  assert.match(android[verify], /--lock\s+\S*pdfium\.lock\.json/); assert.match(android[verify], /--dir\s+\S+/);
});

test('gate 2: the APK hash gate runs after the build, on the APK that was built, with the same lock', () => {
  const apk = at(/scripts\/ci\/check-apk-pdfium\.mjs/); const build = at(BUILD);
  assert.ok(apk > build && build >= 0, 'after the build');
  assert.match(android[apk], /--apk\s+\S+/); assert.match(android[apk], /--lock\s+\S*pdfium\.lock\.json/);
});

test('gate 3: the emulator self-test runs, uploads its report, and the report is checked against the web decisions and the thresholds, confirmed', () => {
  const upload = at(/upload-artifact[\s\S]*engines-report|engines-report[\s\S]*upload-artifact/);
  const check = at(/scripts\/ci\/check-engines-report\.mjs/);
  assert.ok(upload >= 0, 'an artefact upload named engines-report'); assert.ok(check >= 0, 'check-engines-report step');
  assert.match(android[check], /--report\s+\S+/); assert.match(android[check], /--expected\s+\S+/); assert.match(android[check], /--thresholds\s+\S*hermes-thresholds\.json/);
  assert.doesNotMatch(android[check], /--allow-provisional/, 'the merge gate needs confirmed thresholds');
  assert.ok(upload <= check || /if:\s*(always\(\)|\$\{\{\s*!cancelled\(\)\s*\}\})/.test(android[upload]), 'the report is uploaded even when the check fails');
  assert.ok(at(/scripts\/ci\/(engine-decisions|web-decisions)\.mjs/) >= 0 && at(/scripts\/ci\/(engine-decisions|web-decisions)\.mjs/) < check, 'the web decisions are produced before the check');
});

test('the parts run on the APK and web decisions of the build job, one part runs the engine self-test, and the required check needs both jobs', () => {
  assert.match(job('android-build'), /upload-artifact[^\n]*\n\s+with:\n\s+name: android-e2e-apk/);
  assert.match(job('android-build'), /cp "\$\{RUNNER_TEMP\}\/web-decisions\.json" "\$\{RUNNER_TEMP\}\/android-e2e\/web-decisions\.json"/);
  assert.match(job('android-part'), /download-artifact[^\n]*\n\s+with:\n\s+name: android-e2e-apk/);
  assert.match(android[at(/scripts\/ci\/check-engines-report\.mjs/)], /--expected\s+"\$\{RUNNER_TEMP\}\/android-e2e\/web-decisions\.json"/);
  assert.match(job('android-part'), /needs: \[[^\]]*android-build[^\]]*\]/);
  const parts = readFileSync(resolve(ROOT, 'scripts/ci/android-parts.sh'), 'utf8');
  assert.match(parts, /^    [a-z]+\) echo "[^"]*\bboot_engines\b[^"]*" ;;$/m, 'a part lists boot_engines');
  assert.match(job('android'), /needs: \[changes, android-build, android-part\]/);
  assert.match(job('android'), /\[ "\$\{BUILD\}" = "success" \] && \[ "\$\{PARTS\}" = "success" \]/);
});

test('gate 3 cannot be skipped by the split: exactly one matrix part turns the self-test on, its job reads that flag, and every gate step depends on that flag alone', () => {
  const part = job('android-part');
  const matrix = /\n        part: \[([^\]]+)\]/.exec(part)[1].split(',').map((x) => x.trim());
  const engines = matrix.filter((name) => {
    const r = spawnSync('bash', ['scripts/ci/android-parts.sh', 'flags', name], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, 'flags ' + name + ': ' + r.stderr);
    return r.stdout.split('\n').includes('engines=true');
  });
  assert.equal(engines.length, 1, 'parts with engines=true: ' + engines);
  assert.match(part, /\n      ANDROID_PART: [^\n]*matrix\.part/);
  assert.match(part, /\n        id: part\n        run: bash scripts\/ci\/android-parts\.sh flags "\$\{ANDROID_PART\}" \| tee -a "\$\{GITHUB_OUTPUT\}"\n/);
  const cond = (re) => { const s = android[at(re)]; assert.ok(s, String(re)); return /^(?:- |        )if: (.+)$/m.exec(s)?.[1] ?? ''; };
  const on = "steps.part.outputs.engines == 'true'";
  assert.equal(cond(/run-engines-selftest\.sh/), on);
  assert.equal(cond(/name: Upload engines-report/), 'always() && ' + on);
  assert.equal(cond(/check-engines-report\.mjs/), on);
  for (const re of [/check-pdfium-lock\.mjs/, /verify-pdfium\.mjs/, /check-apk-pdfium\.mjs/]) assert.equal(cond(re), '', String(re) + ' has no condition in android-build');
  for (const name of ['android-build', 'android-part']) assert.doesNotMatch(job(name), /^    continue-on-error:/m, name);
  assert.match(job('android'), /^    if: [^\n]*always\(\)/m);
});

test('no step of these gates can fail silently: no continue-on-error, no `|| true`, no `if` that skips them when the module changed', () => {
  for (const re of [/check-pdfium-lock\.mjs/, /verify-pdfium\.mjs/, /check-apk-pdfium\.mjs/, /check-engines-report\.mjs/]) {
    const s = android[at(re)]; assert.ok(s, String(re));
    assert.doesNotMatch(s, /continue-on-error:\s*true/); assert.doesNotMatch(s, /\|\|\s*(true|:)\b/); assert.doesNotMatch(s, /set \+e/);
    const cond = /\n\s+if:\s*(.+)/.exec(s)?.[1] ?? '';
    assert.doesNotMatch(cond, /full-android|nightly|schedule|workflow_dispatch/, `${String(re)} must run on every pull request that reaches the android job`);
  }
});

test('the node tests of the five scripts are in the node --test step, so they run on every pull request', () => {
  for (const f of ['check-pdfium-lock', 'verify-pdfium', 'check-apk-pdfium', 'check-engines-report', 'engine-decisions', 'android-engines-ci']) assert.match(yml, new RegExp(`scripts/ci/${f}\\.test\\.mjs`), f);
});

