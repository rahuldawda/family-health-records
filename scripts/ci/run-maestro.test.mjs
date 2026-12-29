// Checks on scripts/ci/run-maestro.sh, which only runs on an emulator: static ones, and run_flow with a stand-in for Maestro and adb. Run: node --test scripts/ci/run-maestro.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = readFileSync(new URL('./run-maestro.sh', import.meta.url), 'utf8');
const functions = [...script.matchAll(/^([a-z0-9_]+)\(\) \{[^\n]*\n([\s\S]*?)^\}/gm)].map(([, name, body]) => ({ name, body }));

test('STORY-092 no function of run-maestro.sh changes the flow time limit of the flows that follow it', () => {
  assert.ok(functions.some((f) => f.name === 's5b3_checks'));
  assert.deepEqual(functions.filter((f) => /\bexport FLOW_TIMEOUT\b/.test(f.body)).map((f) => f.name), []);
});
test('a limit set with `local -x` reaches child scripts and ends with the function', () => {
  const out = execFileSync('bash', ['-c', 'export FLOW_TIMEOUT=240; f() { local -x FLOW_TIMEOUT=99; bash -c \'echo $FLOW_TIMEOUT\'; }; f; echo $FLOW_TIMEOUT'], { encoding: 'utf8' });
  assert.equal(out, '99\n240\n');
});
test('a flow killed by its time limit says so', () => assert.match(functions.find((f) => f.name === 'run_flow').body, /title=Flow timed out::/));

// Job 159411540487: the diagnostics run "maestro hierarchy", which writes a newer maestro.log; run_flow then judged that one and never retried a lost connection.
const flowRun = (failure, code = 1) => {
  const dir = mkdtempSync(join(tmpdir(), 'run-flow-'));
  try {
    const sh = `set -uo pipefail
MODE=english; MAESTRO_OUT='${dir}/out'; FLOW_DIR='${dir}'; HOME='${dir}/home'; START_RETRIES=""; DRIVER_LOST_COUNT=0; GITHUB_STEP_SUMMARY=""
mkdir -p "\${MAESTRO_OUT}" "\${HOME}/.maestro/tests"
. scripts/ci/maestro-start-failure.sh
timeout() { shift; "$@"; }
bash() { :; }
adb() { echo 'topResumedActivity=dev.fhr.app/.MainActivity'; }
ensure_device_online() { :; }; adb_recover() { :; }; warm_up_driver() { :; }
maestro() {
  if [ "$1" = hierarchy ]; then mkdir -p "\${HOME}/.maestro/tests/b"; sleep 0.05; echo ok > "\${HOME}/.maestro/tests/b/maestro.log"; return 0; fi
  echo run >> '${dir}/runs'
  [ "$(wc -l < '${dir}/runs')" -eq 1 ] || return 0
  sleep 0.05
  mkdir -p "\${MAESTRO_OUT}/F-debug/.maestro/tests/a"
  printf '%s\\n' '<testsuites><testsuite><testcase time="0"><failure>${failure.junit}</failure></testcase></testsuite></testsuites>' > "\${MAESTRO_OUT}/F.xml"
  printf '%b' '${failure.log}' > "\${MAESTRO_OUT}/F-debug/.maestro/tests/a/maestro.log"
  return ${code}
}
dump_diagnostics() { maestro hierarchy; }
run_flow() {
${functions.find((f) => f.name === 'run_flow').body}}
run_flow F; echo "exit $?"`;
    const out = spawnSync('bash', ['-c', sh], { encoding: 'utf8', cwd: new URL('../..', import.meta.url) });
    return { out: out.stdout + out.stderr, runs: readFileSync(join(dir, 'runs'), 'utf8').trim().split('\n').length };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
test('a flow whose device connection was lost runs once more, although the diagnostics wrote a newer Maestro log', () => {
  const r = flowRun({ junit: 'Device server died', log: 'Caused by: io.grpc.StatusRuntimeException: UNAVAILABLE\\nCaused by: java.io.IOException: Command failed (tcp:42719): closed\\n' });
  assert.match(r.out, /Maestro driver connection lost::F/);
  assert.match(r.out, /exit 0/);
  assert.equal(r.runs, 2);
});
test('a flow that failed on an assertion does not run again', () => {
  const r = flowRun({ junit: 'Assertion is false: home-title is visible', log: 'Element not found\\n' });
  assert.match(r.out, /exit 1/);
  assert.equal(r.runs, 1);
});

// Job 160083071779: "Maestro Android driver did not start up in time" after Maestro's 15 s wait, no JUnit file, the message on the console only. The start-only
// rule needs under 10 s, so the stand-in runs one attempt with a clock that is past it.
const STARTUP = 'maestro.MaestroDriverStartupException$AndroidDriverTimeoutException: Maestro Android driver did not start up in time';
const startupRun = ({ junit = '', print = STARTUP, code = 1, used = 0, always = false, secs = 30 }) => {
  const dir = mkdtempSync(join(tmpdir(), 'run-flow-'));
  try {
    const sh = `set -uo pipefail
MODE=english; MAESTRO_OUT='${dir}/out'; FLOW_DIR='${dir}'; HOME='${dir}/home'; START_RETRIES=""; DRIVER_LOST_COUNT=${used}; GITHUB_STEP_SUMMARY='${dir}/summary'
mkdir -p "\${MAESTRO_OUT}" "\${HOME}/.maestro/tests"
. scripts/ci/maestro-start-failure.sh
timeout() { shift; "$@"; }
bash() { :; }
adb() { echo 'topResumedActivity=dev.fhr.app/.MainActivity'; }
ensure_device_online() { :; }; adb_recover() { echo recovered; }; warm_up_driver() { echo warmed; }
seed() { echo seeded; }; RETRY_SEED=seed
maestro() {
  echo run >> '${dir}/runs'
  ${always ? '' : `[ "$(wc -l < '${dir}/runs')" -eq 1 ] || { echo "second attempt passed"; return 0; }`}
  SECONDS=$((SECONDS + ${secs}))
  ${junit ? `echo '<testsuites><testsuite><testcase time="20"><failure message="${junit}"/></testcase></testsuite></testsuites>' > "\${MAESTRO_OUT}/F.xml"` : ':'}
  printf '%s\\n' '${print}' >&2
  return ${code}
}
dump_diagnostics() { :; }
run_flow() {
${functions.find((f) => f.name === 'run_flow').body}}
run_flow F; echo "exit $?"
echo "count \${DRIVER_LOST_COUNT}"; cat "\${MAESTRO_OUT}/start-retries.txt" 2> /dev/null; true`;
    const out = spawnSync('bash', ['-c', sh], { encoding: 'utf8', cwd: new URL('../..', import.meta.url) });
    let summary = '';
    try { summary = readFileSync(join(dir, 'summary'), 'utf8'); } catch { /* none written */ }
    return { out: out.stdout, all: out.stdout + out.stderr, summary, runs: readFileSync(join(dir, 'runs'), 'utf8').trim().split('\n').length };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
test('a flow whose Maestro driver did not start up runs once more, after recovery and the seed, and is counted', () => {
  const r = startupRun({});
  assert.equal(r.runs, 2, r.all);
  assert.match(r.out, /MaestroDriverStartupException\$AndroidDriverTimeoutException/); // the console output is still shown
  assert.match(r.out, /::warning title=Maestro driver did not start up::F /);
  assert.match(r.out, /recovered\nwarmed\nseeded\n/);
  assert.match(r.out, /exit 0\ncount 1\ndriver-startup-retry: F \(english boot\)/);
  assert.match(r.summary, /driver did not start up for F/);
});
test('it runs again only once per flow', () => {
  const r = startupRun({ always: true });
  assert.equal(r.runs, 2, r.all);
  assert.match(r.out, /exit 1/);
});
test('with the job\'s driver retries used up it does not run again, and says so', () => {
  const r = startupRun({ used: 3 });
  assert.equal(r.runs, 1, r.all);
  assert.match(r.out, /::error title=Maestro driver retries used up::F .*not retried/);
  assert.match(r.out, /exit 1/);
});
for (const [what, how] of [
  ['the flow wrote a JUnit file with an assertion', { junit: 'Assertion is false: home-title is visible' }],
  ['it was killed by the time limit (exit 124)', { code: 124 }],
  ['the output does not name the exception', { print: 'Element not found: Text matching regex: x' }],
]) {
  test(`no second run when ${what}`, () => {
    const r = startupRun(how);
    assert.equal(r.runs, 1, r.all);
    assert.match(r.out, new RegExp(`exit ${how.code ?? 1}`));
  });
}

// qa-lead, 25 Dec 2026: the under-10-s retry draws on the same per-job budget, and a lost connection never re-runs a flow that exited 124 or above.
const neverStarted = { secs: 2, print: 'no driver' }; // under 10 s, no JUnit file
test('the under-10-s retry counts against the per-job budget', () => {
  const r = startupRun({ ...neverStarted, used: 2 });
  assert.equal(r.runs, 2, r.all);
  assert.match(r.out, /::warning title=Maestro did not start::retrying F once \(3 of 3 /);
  assert.match(r.out, /exit 0\ncount 3\nstart-retry: F /);
});
test('with the budget used up the under-10-s case does not run again, and says so', () => {
  const r = startupRun({ ...neverStarted, used: 3 });
  assert.equal(r.runs, 1, r.all);
  assert.match(r.out, /::error title=Maestro driver retries used up::F .*Maestro did not start; not retried/);
  assert.doesNotMatch(r.out, /::warning title=Maestro did not start/);
  assert.match(r.out, /exit 1\ncount 3/);
});
for (const code of [124, 137]) {
  test(`a lost connection does not re-run a flow that exited ${code}`, () => {
    const r = flowRun({ junit: 'Device server died', log: 'Caused by: io.grpc.StatusRuntimeException: UNAVAILABLE\\nCaused by: java.io.IOException: Command failed (tcp:42719): closed\\n' }, code);
    assert.equal(r.runs, 1, r.out);
    assert.match(r.out, new RegExp(`exit ${code}`));
  });
}

// Job 162341141361 (29 Dec 2026): the warm-up before the one retry asked twice in 9 s, got no answer, and the retry ran on a driver that was not there. It answered 9 s later.
const warmUp = (answersAt) => {
  const dir = mkdtempSync(join(tmpdir(), 'warm-up-'));
  try {
    const sh = `set -euo pipefail
MODE=english; RUNNER_TEMP='${dir}'; asks=0
timeout() { shift; "$@"; }
bash() { :; }
sleep() { SECONDS=$((SECONDS + $1)); }
adb() { echo 1; }
maestro() { asks=$((asks + 1)); SECONDS=$((SECONDS + 4)); [ "\${asks}" -ge ${answersAt} ]; }
warm_up_driver() {
${functions.find((f) => f.name === 'warm_up_driver').body}}
warm_up_driver; echo "asks \${asks}, \${SECONDS} s, exit $?"`;
    const r = spawnSync('bash', ['-c', sh], { encoding: 'utf8', cwd: new URL('../..', import.meta.url) });
    return r.stdout + r.stderr;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
test('the warm-up asks once when the driver answers', () => assert.match(warmUp(1), /maestro hierarchy ok in \d+ s \(round 1\)\nasks 1, /));
test('the warm-up waits for a driver that answers later', () => {
  const out = warmUp(5);
  assert.match(out, /maestro hierarchy ok in \d+ s \(round 3\)\nasks 5, /);
  assert.doesNotMatch(out, /::warning/);
});
test('the warm-up gives up on a driver that never answers, says so, and does not fail the job', () => {
  const out = warmUp(1e6);
  assert.match(out, /::warning title=Maestro warm-up failed::.* in \d+ rounds/);
  const s = Number(/asks \d+, (\d+) s, exit 0/.exec(out)?.[1]);
  assert.ok(s >= 150 && s < 200, out);
});
