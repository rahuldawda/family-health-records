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
const flowRun = (failure) => {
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
  return 1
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
