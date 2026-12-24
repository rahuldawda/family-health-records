// The instrumented tests of the intake module run from the APK android-build made (scripts/ci/s5a7-checks.sh, a7_instrumented_prebuilt; docs/CI.md).
// `am instrument` exits 0 when a test fails, so this proves that only a full "OK (n tests)" passes. Fake adb and aapt2, no device.
// Run: node --test scripts/ci/instrumented-tests.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const ROOT = resolve(import.meta.dirname, '../..');

function run(output, { apk = true, installExit = 0, instrumentExit = 0 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'fhr-instr-'));
  try {
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'T.kt'), 'class T {\n  @Test fun a() {}\n  @Test\n  fun b() {}\n}\n');
    writeFileSync(join(dir, 'out.txt'), output);
    writeFileSync(join(dir, 'aapt2'), '#!/bin/sh\necho dev.fhr.intake.test\n');
    writeFileSync(join(dir, 'adb'), `#!/bin/sh\necho "$*" >> "${dir}/adb.log"\ncase "$1" in\n  install) exit ${installExit} ;;\n  shell) cat "${dir}/out.txt"; exit ${instrumentExit} ;;\nesac\n`);
    for (const f of ['aapt2', 'adb']) chmodSync(join(dir, f), 0o755);
    if (apk) writeFileSync(join(dir, 't.apk'), '');
    const r = spawnSync('bash', ['-c', 'set -euo pipefail; a7_step() { :; }; . scripts/ci/s5a7-checks.sh; a7_instrumented'], {
      cwd: ROOT,
      encoding: 'utf8',
      env: { PATH: `${dir}:${process.env.PATH}`, A7_TEST_APK: join(dir, 't.apk'), A7_TEST_SOURCES: join(dir, 'src') },
    });
    return { status: r.status, out: r.stdout + r.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('STORY-001 instrumented tests pass only when every test is reported OK', () => {
  const ok = run('\ndev.fhr.intake.T:..\n\nTime: 1.2\n\nOK (2 tests)\n\n');
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /instrumented result: 2 tests passed/);
});

test('STORY-001 instrumented tests fail on a failure, a crash, too few tests, no result, and a failed adb', () => {
  const bad = {
    failure: run('..F\nThere was 1 failure:\n\nFAILURES!!!\nTests run: 2,  Failures: 1\n'),
    crash: run('INSTRUMENTATION_RESULT: shortMsg=Process crashed.\nINSTRUMENTATION_CODE: 0\n'),
    crashAfterOk: run('OK (2 tests)\nINSTRUMENTATION_FAILED: x\n'),
    tooFew: run('OK (1 test)\n'),
    none: run('OK (0 tests)\n'),
    empty: run(''),
    install: run('OK (2 tests)\n', { installExit: 1 }),
    adb: run('OK (2 tests)\n', { instrumentExit: 1 }),
    noApk: run('OK (2 tests)\n', { apk: false }),
  };
  for (const [name, r] of Object.entries(bad)) {
    assert.notEqual(r.status, 0, `${name}\n${r.out}`);
    assert.match(r.out, /::error title=/, name);
  }
});

test('STORY-001 every CI job that runs Gradle for the test APK uses the Maven Central mirror, and the release build does not', () => {
  const read = (f) => readFileSync(resolve(ROOT, '.github/workflows', f), 'utf8');
  for (const f of ['ci.yml', 'android-flows.yml']) {
    const yml = read(f);
    const copy = yml.indexOf('cp scripts/ci/gradle-central-mirror.init.gradle');
    assert.ok(copy > 0 && copy < yml.indexOf('./gradlew'), `${f}: the init script is in place before the first Gradle call`);
  }
  const release = read('release.yml');
  assert.doesNotMatch(release, /gradle-central-mirror|storage-download/);
  assert.match(release, /--label gradle-build --tries 4 --delay 300 -- \.\/gradlew assembleRelease/, 'no mirror, so the release build waits and tries again');
  assert.match(release, /cache-disabled: true/);
});
