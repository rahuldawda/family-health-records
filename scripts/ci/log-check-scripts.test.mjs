// STORY-009 and STORY-001: the log checks of the two Android driver scripts, run for real against stand-in adb, maestro, node and psql.
// Until amend-log-check-gaps.mjs is applied the scripts under test are its result, made in a temporary copy. FHR_SCRIPTS_AS_IS=1 runs the files as they are in the tree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { EDITS, amended } from '../../docs/testing/s5-protected-amendments/amend-log-check-gaps.mjs';

const ROOT = resolve(import.meta.dirname, '../..');
const STD = 'a'.repeat(64); const CALM = 'c'.repeat(64);

function tree() {
  const dir = mkdtempSync(join(tmpdir(), 'log-check-'));
  mkdirSync(join(dir, 'scripts/ci'), { recursive: true });
  cpSync(join(ROOT, 'scripts/ci/logcat-proof.sh'), join(dir, 'scripts/ci/logcat-proof.sh'));
  cpSync(join(ROOT, 'e2e/mobile'), join(dir, 'e2e/mobile'), { recursive: true });
  const applied = readFileSync(join(ROOT, 'e2e/mobile/STORY-001-upload-device-checks.sh'), 'utf8').includes('logcat_app_holds');
  if (!process.env.FHR_SCRIPTS_AS_IS && !applied) for (const [file, text] of Object.entries(amended(ROOT))) writeFileSync(join(dir, file), text);
  return dir;
}

const STUBS = {
  // the device's log is $DEVICE_LOG. `logcat -v` is a stream of it, `logcat -c` empties it.
  adb: `case "$1 $2" in
  "logcat -v") exec timeout 60 tail -n +1 -f "$DEVICE_LOG" ;;
  "logcat -c") : > "$DEVICE_LOG" ;;
  "logcat -d") cat "$DEVICE_LOG" ;;
  "shell log") echo "12-21 05:00:00.000  5000  5000 I FhrCheck: $5" >> "$DEVICE_LOG" ;;
  "shell pidof") echo 11422 ;;
  "shell dumpsys") [ "$3" != window ] || printf '  Window #1 dev.fhr.app\\n    fl=SECURE \\n' ;;
esac
exit 0`,
  // as the shim of s5a7-checks.sh: the log is cleared before a flow unless FHR_KEEP_LOGCAT is set. The flow named in LEAK_FLOW writes LEAK_LINE (on its LEAK_NTH run).
  maestro: `[ -n "$FHR_KEEP_LOGCAT" ] || : > "$DEVICE_LOG"
name=$(basename "$2" .yaml)
echo "12-21 05:00:01.000 11422 11440 I ReactNativeJS: ran $name" >> "$DEVICE_LOG"
echo "$name" >> "$STATE/flows"
[ "$name" != STORY-009-save-anyway ] || : > "$STATE/two"
if [ "$name" = "$LEAK_FLOW" ] && [ "$(grep -cx "$name" "$STATE/flows")" = "\${LEAK_NTH:-1}" ]; then echo "12-21 05:00:02.000 11422 11440 I ReactNativeJS: $LEAK_LINE" >> "$DEVICE_LOG"; fi
sleep 0.2`,
  node: `case "$2" in
  duplicates-env) echo "export SKIP=a SAVE_ANYWAY=b REASON=c SKIPPED=d" ;;
  seed-duplicates) rm -f "$STATE/two"; [ "$3" != calm ] || : > "$STATE/calm"; printf 'WHO=owner\\nPARENT=p\\nOWNER_PROFILE=o\\n' ;;
  duplicates-sentence) echo "export SAME_RE=x" ;;
  duplicates-trash) echo "export TRASH_RE=x" ;;
  duplicates-counts) printf 'DOCS=1\\nUPLOADING=0\\nACTIVITY=1\\n' ;;
esac`,
  psql: `for sql; do :; done
case "$sql" in
  *"union select source_sha256"*) case "$HASHES" in empty) ;; bad) echo "ERROR: no such column" ;; *) if [ -e "$STATE/calm" ]; then echo ${CALM}; else echo ${STD}; fi ;; esac ;;
  *"count(distinct sha256)"*) echo 1 ;;
  *"select page_count"*) echo "3|0|application/pdf" ;;
  *"count(*)"*) if [ -e "$STATE/two" ]; then echo 2; else echo 1; fi ;;
esac`,
};

function run(script, env = {}) {
  const dir = tree(); const bin = join(dir, 'bin'); const state = join(dir, 'state');
  mkdirSync(bin); mkdirSync(state);
  for (const [name, body] of Object.entries(STUBS)) { writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`); chmodSync(join(bin, name), 0o755); }
  writeFileSync(join(dir, 'device.log'), '');
  const r = spawnSync('sh', [`e2e/mobile/${script}`], {
    cwd: dir, encoding: 'utf8', timeout: 120_000,
    env: { PATH: `${bin}:${process.env.PATH}`, DEVICE_LOG: join(dir, 'device.log'), STATE: state, PSQL: 'psql db', OWNER_PROFILE: 'o', WHO: 'owner', PERSON_ID: 'p', VIEWER: 'v', ...env },
  });
  rmSync(dir, { recursive: true, force: true });
  return { status: r.status, out: `${r.stdout}${r.stderr}` };
}

const dup = 'STORY-009-duplicate-file.sh';
const up = 'STORY-001-upload.sh';

test('STORY-009 the log check passes when no hash was logged', () => {
  const r = run(dup);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /ok: no hash of the fixture in logcat/);
});

test('STORY-009 a hash logged by a standard flow fails', () => {
  const r = run(dup, { LEAK_FLOW: 'STORY-009-trash', LEAK_LINE: STD });
  assert.notEqual(r.status, 0, r.out);
  assert.ok(!r.out.includes(STD), 'the hash is not printed');
});

for (const [flow, nth] of [['STORY-009-first-save', '2'], ['STORY-009-calm', '1']]) {
  test(`STORY-009 a hash logged by the Calm flow ${flow} fails`, () => {
    const r = run(dup, { LEAK_FLOW: flow, LEAK_NTH: nth, LEAK_LINE: CALM });
    assert.notEqual(r.status, 0, r.out);
  });
}

for (const HASHES of ['empty', 'bad']) {
  test(`STORY-009 a list of hashes that is ${HASHES} of hashes fails with an ::error line`, () => {
    const r = run(dup, { HASHES });
    assert.notEqual(r.status, 0, r.out);
    assert.match(r.out, /^::error title=The hash check could not run::/m);
  });
}

test('STORY-001 the file name check passes when no name was logged', () => {
  const r = run(up);
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /ok: no file name in logcat/);
});

for (const [what, flow, line] of [
  ['the old canary word, in an early flow', 'STORY-001-upload-file', 'CANARY-name'],
  ["a fixture's name, in an early flow", 'STORY-006-optimise', 'picked fhr-fixture-scan.pdf'],
  ["a fixture's name, in the last flow", 'STORY-001-upload-viewer', 'picked fhr-photo-2.jpg'],
]) {
  test(`STORY-001 ${what}, fails`, () => {
    const r = run(up, { LEAK_FLOW: flow, LEAK_LINE: line });
    assert.notEqual(r.status, 0, r.out);
    assert.match(r.out, /FAIL: /);
  });
}

test('STORY-001 the log step without a recorded log fails', () => {
  const dir = tree();
  const r = spawnSync('sh', ['e2e/mobile/STORY-001-upload-device-checks.sh', 'logs'], { cwd: dir, encoding: 'utf8', env: { PATH: process.env.PATH } });
  rmSync(dir, { recursive: true, force: true });
  assert.notEqual(r.status, 0, r.stdout);
  assert.match(r.stdout, /^::error title=The file name check could not run::/m);
});

test('the amendment names only the three driver scripts', () => {
  assert.deepEqual(Object.keys(EDITS), ['e2e/mobile/STORY-009-duplicate-file.sh', 'e2e/mobile/STORY-001-upload.sh', 'e2e/mobile/STORY-001-upload-device-checks.sh']);
});
