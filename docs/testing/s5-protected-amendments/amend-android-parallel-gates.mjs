#!/usr/bin/env node
// Amendment of the PROTECTED scripts/ci/android-engines-ci.test.mjs (devops-release, 23 Dec 2026; needs the qa-lead: the assertions move; v2 by qa-lead adds the test that gate 3 cannot be switched off through the part flags). The `android` job was split (docs/CI.md, "Android in
// parallel parts"): gates 1, 2 and 4 are in `android-build`, gate 3 is in `android-part` (on the APK and web decisions android-build made), and `android` passes only when both did. Every check of
// the old test is kept, on the steps of both jobs in order; two are added: the APK and web decisions reach the parts, and one part runs the engine self-test under the required check.
//
//   node docs/testing/s5-protected-amendments/amend-android-parallel-gates.mjs --check
//   node docs/testing/s5-protected-amendments/amend-android-parallel-gates.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'scripts/ci/android-engines-ci.test.mjs';
const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const edits = [
  ["// S5-A5 merge gates 1 to 4 as CI steps (ADR-010 status line): the checks only count if the workflow runs them, in the right order, and nothing lets a failure pass. This reads .github/workflows/ci.yml, the\n// android job: (1)",
    "// S5-A5 merge gates 1 to 4 as CI steps (ADR-010 status line): the checks only count if the workflow runs them, in the right order, and nothing lets a failure pass. This reads .github/workflows/ci.yml, the\n// android-build and android-part jobs, which the required check `android` needs: (1)"],
  ["const android = steps(job('android'));\n",
    "const android = [...steps(job('android-build')), ...steps(job('android-part'))];\n"],
  ["test('no step of these gates can fail silently",
    `test('the parts run on the APK and web decisions of the build job, one part runs the engine self-test, and the required check needs both jobs', () => {
  assert.match(job('android-build'), /upload-artifact[^\\n]*\\n\\s+with:\\n\\s+name: android-e2e-apk/);
  assert.match(job('android-build'), /cp "\\$\\{RUNNER_TEMP\\}\\/web-decisions\\.json" "\\$\\{RUNNER_TEMP\\}\\/android-e2e\\/web-decisions\\.json"/);
  assert.match(job('android-part'), /download-artifact[^\\n]*\\n\\s+with:\\n\\s+name: android-e2e-apk/);
  assert.match(android[at(/scripts\\/ci\\/check-engines-report\\.mjs/)], /--expected\\s+"\\$\\{RUNNER_TEMP\\}\\/android-e2e\\/web-decisions\\.json"/);
  assert.match(job('android-part'), /needs: \\[[^\\]]*android-build[^\\]]*\\]/);
  const parts = readFileSync(resolve(ROOT, 'scripts/ci/android-parts.sh'), 'utf8');
  assert.match(parts, /^    [a-z]+\\) echo "[^"]*\\bboot_engines\\b[^"]*" ;;$/m, 'a part lists boot_engines');
  assert.match(job('android'), /needs: \\[changes, android-build, android-part\\]/);
  assert.match(job('android'), /\\[ "\\$\\{BUILD\\}" = "success" \\] && \\[ "\\$\\{PARTS\\}" = "success" \\]/);
});

test('gate 3 cannot be skipped by the split: exactly one matrix part turns the self-test on, its job reads that flag, and every gate step depends on that flag alone', () => {
  const part = job('android-part');
  const matrix = /\\n        part: \\[([^\\]]+)\\]/.exec(part)[1].split(',').map((x) => x.trim());
  const engines = matrix.filter((name) => {
    const r = spawnSync('bash', ['scripts/ci/android-parts.sh', 'flags', name], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(r.status, 0, 'flags ' + name + ': ' + r.stderr);
    return r.stdout.split('\\n').includes('engines=true');
  });
  assert.equal(engines.length, 1, 'parts with engines=true: ' + engines);
  assert.match(part, /\\n      ANDROID_PART: [^\\n]*matrix\\.part/);
  assert.match(part, /\\n        id: part\\n        run: bash scripts\\/ci\\/android-parts\\.sh flags "\\$\\{ANDROID_PART\\}" \\| tee -a "\\$\\{GITHUB_OUTPUT\\}"\\n/);
  const cond = (re) => { const s = android[at(re)]; assert.ok(s, String(re)); return /^(?:- |        )if: (.+)$/m.exec(s)?.[1] ?? ''; };
  const on = "steps.part.outputs.engines == 'true'";
  assert.equal(cond(/run-engines-selftest\\.sh/), on);
  assert.equal(cond(/name: Upload engines-report/), 'always() && ' + on);
  assert.equal(cond(/check-engines-report\\.mjs/), on);
  for (const re of [/check-pdfium-lock\\.mjs/, /verify-pdfium\\.mjs/, /check-apk-pdfium\\.mjs/]) assert.equal(cond(re), '', String(re) + ' has no condition in android-build');
  for (const name of ['android-build', 'android-part']) assert.doesNotMatch(job(name), /^    continue-on-error:/m, name);
  assert.match(job('android'), /^    if: [^\\n]*always\\(\\)/m);
});

test('no step of these gates can fail silently`],
  ["import { resolve } from 'node:path';\n",
    "import { resolve } from 'node:path';\nimport { spawnSync } from 'node:child_process';\n"],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [old, neu] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) {
    process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${old.slice(0, 60)}\nNothing was changed.\n`);
    process.exit(1);
  }
  text = text.replace(old, () => neu);
}
if (check) {
  process.stdout.write('ok: every old text found exactly once\n');
  process.exit(0);
}
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
