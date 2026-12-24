import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const root = join(import.meta.dirname, '..', '..');
const LOG = [
  '12-24 13:36:10.000  9627  9645 I ReactNativeJS: {"event":"upload_failed","errorCode":"save_failed"}',
  '12-24 13:36:11.000  9627  9645 I ReactNativeJS: {"event":"link_received","errorCode":"x","count":1} someone@example.test',
  '12-24 13:36:12.000  9627  9645 I ReactNativeJS: {"event":"oops"} eyJtoken',
  '12-24 13:36:12.500  9627  9645 I ReactNativeJS: free words that are not an event',
].join('\n');
const UI = '<hierarchy><node text="Hemoglobin 13.2" resource-id="upload-review-title" class="v" bounds="[0,24][320,80]"></node><node text="secret words" resource-id="" bounds="[0,80][320,90]"></node></hierarchy>';

/** A directory with a fake adb (and a fake maestro that exits `rc`), put first in PATH. */
function fakes(rc = 1) {
  const dir = mkdtempSync(join(tmpdir(), 'snap-'));
  writeFileSync(join(dir, 'log.txt'), `${LOG}\n`);
  writeFileSync(join(dir, 'ui.xml'), UI);
  writeFileSync(join(dir, 'adb'), `#!/bin/sh
case "$*" in
  "logcat -d"*) cat "${dir}/log.txt" ;;
  "shell date"*) echo 13:36:13 ;;
  "shell pidof"*) echo 9627 ;;
  "shell cat"*) cat "${dir}/ui.xml" ;;
esac
`);
  writeFileSync(join(dir, 'maestro'), `#!/bin/sh\nexit ${rc}\n`);
  for (const f of ['adb', 'maestro']) chmodSync(join(dir, f), 0o755);
  return { dir, env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, RUNNER_TEMP: dir, MAESTRO_OUT: dir, FHR_REPO_ROOT: root, ADB_REAL: 'adb' } };
}

test('the snapshot prints event lines, ids and bounds, and no text, token or address', () => {
  const { env } = fakes();
  const out = execFileSync('bash', [join(root, 'scripts/ci/failed-flow-snapshot.sh'), 'STORY-009-font-scale'], { env, encoding: 'utf8' });
  assert.match(out, /13:36:13/);
  assert.match(out, /"event":"upload_failed","errorCode":"save_failed"/);
  assert.match(out, /id=upload-review-title bounds=\[0,24\]\[320,80\]/);
  assert.doesNotMatch(out, /Hemoglobin|secret words|free words|eyJ|example\.test/);
});

test('its redaction is the one of dump_diagnostics (redact_link_line)', () => {
  const expr = /redact_link_line\(\) \{\n {2}sed -E '([^']+)'/.exec(readFileSync(join(root, 'scripts/ci/run-maestro.sh'), 'utf8'))[1];
  assert.ok(readFileSync(join(root, 'scripts/ci/failed-flow-snapshot.sh'), 'utf8').includes(`sed -E '${expr}'`));
});

for (const [file, fn] of [['s5a7-checks.sh', 'a7_maestro_shim'], ['run-maestro.sh', 'install_maestro_shim']]) {
  test(`${fn}: a failed flow is snapshotted before the shim returns, a passed one is not`, () => {
    const body = new RegExp(`^${fn}\\(\\) \\{\\n[\\s\\S]*?^\\}\\n`, 'm').exec(readFileSync(join(root, 'scripts/ci', file), 'utf8'))[0];
    for (const rc of [1, 0]) {
      const { env } = fakes(rc);
      const out = execFileSync('bash', ['-c', `${body}\nshim="$(${fn})"; "$shim/maestro" test some/STORY-009-font-scale.yaml || true`], { env, encoding: 'utf8' });
      assert.equal(out.includes('at the moment of failure: STORY-009-font-scale'), rc === 1, out);
    }
  });
}

test('print-app-codes shows the errorCode with the token, and says when no line matches', () => {
  const { env } = fakes();
  const run = (pat) => execFileSync('bash', [join(root, 'scripts/ci/print-app-codes.sh'), pat], { env, encoding: 'utf8' });
  assert.equal(run('upload_[a-z0-9_]+'), '13:36:10.000 pid 9627 upload_failed save_failed\n');
  assert.equal(run('nothing_[a-z]+'), '(no line of the app matches nothing_[a-z]+)\n');
});
