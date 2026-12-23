#!/usr/bin/env node
// Amendment of the PROTECTED scripts/ci/android-engines-ci.test.mjs (devops-release, 23 Dec 2026; needs the qa-lead: the assertions move). The `android` job was split (docs/CI.md, "Android in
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

test('no step of these gates can fail silently`],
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
