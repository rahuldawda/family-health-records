// Checks on scripts/ci/run-maestro.sh, which only runs on an emulator: static ones, and run_flow with a stand-in for Maestro and adb. Run: node --test scripts/ci/run-maestro.test.mjs
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
ensure_device_online() { :; }; adb_recover() { :; }; warm_up_driver() { :; }; flow_opens_app() { :; }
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
ensure_device_online() { :; }; adb_recover() { echo recovered; }; warm_up_driver() { echo warmed; }; flow_opens_app() { :; }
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

// Job 164032255184 (31 Dec 2026): the warm-up before a retry presses Home. STORY-014-notices-error goes on from the screen the flow before it left open, so its retry waited in front of the launcher.
const body = (name) => `${name}() {\n${functions.find((f) => f.name === name).body}}\n`;
const LOST = 'Caused by: io.grpc.StatusRuntimeException: UNAVAILABLE\\nCaused by: java.io.IOException: Command failed (tcp:42719): closed\\n';
const started = (...steps) => ['Define variables', 'Apply configuration', ...steps].map((s) => `14:22:58 [ INFO] maestro.cli.runner.CliConsoleListener.onCommandStart: ${s} RUNNING\\n`).join('');
// A phone that knows what is in front. `did` lists the flow's attempts and everything that changes what is in front; the second attempt passes with the app in front, or when the flow opens it.
const lostRun = ({ yaml, steps = [], print = '', junit = 'Device server died', gone = false, answersAt = 1 }) => {
  const dir = mkdtempSync(join(tmpdir(), 'open-screen-'));
  try {
    writeFileSync(join(dir, 'F.yaml'), yaml);
    writeFileSync(join(dir, 'signs-in.yaml'), 'appId: x\n---\n- launchApp:\n    clearState: true\n');
    writeFileSync(join(dir, 'finds.yaml'), 'appId: x\n---\n- scrollUntilVisible:\n    element: x\n');
    writeFileSync(join(dir, 'front'), 'app');
    const sh = `set -euo pipefail
MODE=english; APP_ID=dev.fhr.app; MAESTRO_OUT='${dir}/out'; FLOW_DIR='${dir}'; HOME='${dir}/home'; RUNNER_TEMP='${dir}'; START_RETRIES=""; DRIVER_LOST_COUNT=0; GITHUB_STEP_SUMMARY=""; asks=0
mkdir -p "\${MAESTRO_OUT}" "\${HOME}/.maestro/tests"
. scripts/ci/maestro-start-failure.sh
timeout() { shift; "$@"; }
bash() { :; }
sleep() { :; }
adb() {
  case "$*" in
    *"dumpsys activity"*) echo 'topResumedActivity=dev.fhr.app/.MainActivity' ;;
    *getprop*) echo 1 ;;
    *keyevent*) echo launcher > '${dir}/front'; echo pressed-home >> '${dir}/did' ;;
    *"am "* | *monkey*) echo "adb $*" >> '${dir}/did' ;;
  esac
}
ensure_device_online() { :; }; adb_recover() { ${gone ? `echo launcher > '${dir}/front'` : ':'}; }; dump_diagnostics() { :; }
maestro() {
  if [ "$1" = hierarchy ]; then asks=$((asks + 1)); [ "\${asks}" -ge ${answersAt} ]; return; fi
  case "$*" in *maestro-warmup.yaml*) echo settings > '${dir}/front'; echo opened-settings >> '${dir}/did'; return 0 ;; esac
  echo run >> '${dir}/did'
  if [ "$(grep -c '^run$' '${dir}/did')" -gt 1 ]; then grep -qE 'launchApp|signs-in' '${dir}/F.yaml' || [ "$(cat '${dir}/front')" = app ]; return; fi
  command sleep 0.05
  mkdir -p "\${MAESTRO_OUT}/F-debug/.maestro/tests/a"
  printf '%b' '${started(...steps)}${print ? '' : LOST}' > "\${MAESTRO_OUT}/F-debug/.maestro/tests/a/maestro.log"
  ${print ? `SECONDS=$((SECONDS + 30)); echo '${print}' >&2; return 1` : ''}
  printf '%s\n' '<testsuites><testsuite><testcase time="0"><failure>${junit}</failure></testcase></testsuite></testsuites>' > "\${MAESTRO_OUT}/F.xml"
  return 1
}
${['warm_up_driver', 'flow_opens_app', 'flow_acted', 'run_flow'].map(body).join('')}
rc=0; run_flow F || rc=$?; echo "exit \${rc}"`;
    const out = spawnSync('bash', ['-c', sh], { encoding: 'utf8', cwd: new URL('../..', import.meta.url) });
    return { out: out.stdout + out.stderr, did: readFileSync(join(dir, 'did'), 'utf8').trim().split('\n') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
const GOES_ON = 'appId: x\n---\n- tapOn:\n    id: review-no\n- runFlow:\n    file: finds.yaml\n';
test('a flow that goes on from an open screen is retried with the app still in front: no Home, nothing opened, nothing started', () => {
  for (const how of [{}, { print: STARTUP }, { answersAt: 4 }, { steps: ['Assert that id: review-yes, enabled is visible', 'Run subflows/find-on-screen.yaml when x', 'Run flow when id: x is visible'] }]) {
    const r = lostRun({ yaml: GOES_ON, ...how });
    assert.deepEqual(r.did, ['run', 'run'], r.out);
    assert.match(r.out, /exit 0/);
  }
});
test('it is not run again once it had acted on the screen', () => {
  for (const step of ['Tap on id: review-no', 'Tap on (Optional) id: x', 'Input text 48', 'Swipe from (50%, 28%) to (50%, 14%) in 400 ms', 'Scrolling DOWN until id: x is visible.', 'Repeat while x', 'Press back', 'Enable airplane mode', 'A step Maestro adds later']) {
    const r = lostRun({ yaml: GOES_ON, steps: ['Assert that id: review-yes is visible', step] });
    assert.deepEqual(r.did, ['run'], `${step}\n${r.out}`);
    assert.match(r.out, /had already acted on it: not run again\nexit 1/);
  }
});
test('if its app is gone the retry fails: the app is not started for it', () => {
  const r = lostRun({ yaml: GOES_ON, gone: true });
  assert.deepEqual(r.did, ['run', 'run'], r.out);
  assert.match(r.out, /exit 1/);
});
test('an assertion in such a flow is still not retried', () => {
  const r = lostRun({ yaml: GOES_ON, junit: 'Assertion is false: id: review-yes, enabled is visible' });
  assert.deepEqual(r.did, ['run'], r.out);
  assert.match(r.out, /exit 1/);
});
test('a flow that opens the app itself, also in a subflow, is retried from the launcher as before, whatever it had done', () => {
  for (const flow of ['- runFlow:\n    file: signs-in.yaml\n', '- launchApp:\n    stopApp: true\n', '- runFlow: signs-in.yaml\n', '- runFlow: signs-in.yaml # a comment\n', '- runFlow: "signs-in.yaml"\n']) {
    const r = lostRun({ yaml: `appId: x\n---\n${flow}`, steps: ['Tap on id: x'] });
    assert.deepEqual(r.did, ['run', 'pressed-home', 'run'], `${flow}\n${r.out}`);
    assert.match(r.out, /exit 0/);
  }
});
test('the flows that go on from an open screen are exactly these', () => {
  const sh = `set -euo pipefail\n${body('flow_opens_app')}for f in "$@"; do if ! flow_opens_app "$f"; then basename "$f" .yaml; fi; done`;
  const flows = readdirSync(new URL('../../e2e/mobile/', import.meta.url)).filter((f) => f.endsWith('.yaml')).map((f) => `e2e/mobile/${f}`);
  const goOn = execFileSync('bash', ['-c', sh, 'bash', ...flows], { encoding: 'utf8', cwd: new URL('../..', import.meta.url) }).trim().split('\n').sort();
  assert.deepEqual(goOn, ['STORY-001-text-size-calm-large', 'STORY-001-text-size-calm-normal', 'STORY-001-text-size-calm-open', 'STORY-001-text-size-kept', 'STORY-001-text-size-large', 'STORY-001-text-size-normal', 'STORY-014-notices-error', 'STORY-014-notices-offline', 'STORY-014-notices-see', 'STORY-028-calm-home-for-hierarchy', 'STORY-090-disclaimer-share-continue', 'STORY-102-live-field',
    'STORY-102-live-form-again', 'STORY-102-live-look', 'STORY-102-open-state', 'STORY-102-secure-followed', 'STORY-114-changed-meanwhile-save', 'STORY-114-save-fails-retry']);
});

// STORY-001: s001_text_size with a stand-in phone. `did` lists what was asked of it, in order; `events` is the events log since it was last cleared.
const textSize = ({ opens = ['wm_on_create_called', 'wm_on_resume_called'], onChange = [], fails = '', sticks = true, during = '' } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'text-size-'));
  try {
    const sh = `set -euo pipefail
APP_ID=dev.fhr.app; WHO=owner; PERSON_ID=p1; D='${dir}'; OPENS='${opens.join(' ')}'; ON_CHANGE='${onChange.join(' ')}'; FAILS='${fails}'; STICKS='${sticks}'; DURING='${during}'
echo 1.0 > "$D/scale"; : > "$D/events"
event() { echo "I $1: [1,dev.fhr.app.MainActivity,x]" >> "$D/events"; }
sleep() { :; }
bash() { echo "check $(basename "$1") $2" >> "$D/did"; }
a7_seed() { echo "seed $1" >> "$D/did"; }
adb() {
  case "$*" in
    "shell settings put system font_scale "*)
      [ "$STICKS" = true ] || return 0
      if [ "$6" != "$(cat "$D/scale")" ]; then for e in $ON_CHANGE; do event "$e"; done; fi
      echo "$6" > "$D/scale"; echo "scale $6" >> "$D/did" ;;
    "shell settings get system font_scale") cat "$D/scale" ;;
    "logcat -b events -c") : > "$D/events" ;;
    "logcat -b events -d") cat "$D/events" ;;
    *) echo "unexpected: adb $*"; return 9 ;;
  esac
}
run_flow() {
  echo "flow $1" >> "$D/did"
  if [ "$1" = STORY-001-text-size-open ]; then for e in $OPENS; do event "$e"; done; elif [ -n "$DURING" ]; then event "$DURING"; fi
  [ "$1" != "$FAILS" ]
}
${['s001_scale', 's001_events', 's001_text_size'].map((f) => new RegExp(`^${f}\\(\\) \\{[^}]*?\n[\\s\\S]*?^\\}\n`, 'm').exec(script)[0]).join('')}rc=0; s001_text_size || rc=$?; echo "exit \${rc}"`;
    const out = spawnSync('bash', ['-c', sh], { encoding: 'utf8', cwd: new URL('../..', import.meta.url) });
    return { out: out.stdout + out.stderr, did: readFileSync(join(dir, 'did'), 'utf8').trim().split('\n') };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};
test('STORY-001 the text size goes to 2.0 and back twice while the same form, then Home, is open', () => {
  const r = textSize();
  assert.match(r.out, /exit 0/, r.out);
  assert.deepEqual(r.did, ['seed seed-upload-roles', 'scale 1.0', 'flow STORY-001-text-size-open', 'scale 2.0', 'flow STORY-001-text-size-kept', 'check assert-secure-windows.sh 1', 'scale 1.0', 'flow STORY-001-text-size-kept',
    'scale 2.0', 'flow STORY-001-text-size-large', 'scale 1.0', 'flow STORY-001-text-size-normal',
    'flow STORY-001-text-size-calm-open', 'scale 2.0', 'flow STORY-001-text-size-calm-large', 'scale 1.0', 'flow STORY-001-text-size-calm-normal', 'check timing.sh mark']);
});
test('STORY-001 a screen that was made anew, or an app that left the front and came back, fails the check although every flow passed', () => {
  assert.match(textSize({ onChange: ['wm_on_create_called'] }).out, /wm_on_create_called after font_scale 2\.0[\s\S]* change-to-2\.0 change-to-1\.0 second-change-to-2\.0 second-change-to-1\.0 calm-change-to-2\.0 calm-change-to-1\.0\nexit 1/);
  assert.match(textSize({ onChange: ['wm_on_resume_called'] }).out, /wm_on_resume_called after font_scale 2\.0[\s\S]*exit 1/);
});
test('STORY-001 a resume during a flow (the recovery after a lost driver brings the app back) is not blamed on the text size', () => {
  assert.match(textSize({ during: 'wm_on_resume_called' }).out, /exit 0/);
});
test('STORY-001 an events log without the tags, a text size that was not set, and a failed flow each fail the check', () => {
  assert.match(textSize({ opens: [] }).out, /no-wm_on_create_called-seen no-wm_on_resume_called-seen\nexit 1/);
  assert.match(textSize({ sticks: false }).out, /Text size not set::asked for '2\.0'[\s\S]* change-to-2\.0[\s\S]*exit 1/);
  assert.match(textSize({ fails: 'STORY-001-text-size-kept' }).out, /words-lost-at-2\.0 words-lost-at-1\.0\nexit 1/);
  assert.match(textSize({ fails: 'STORY-001-text-size-calm-open' }).out, / calm-not-open\nexit 1/);
  const open = textSize({ fails: 'STORY-001-text-size-open' });
  assert.match(open.out, /the form could not be filled\nexit 1/);
  assert.equal(open.did.at(-1), 'flow STORY-001-text-size-open', 'nothing goes on from a form that is not open');
});
test('STORY-001 the later text size flows never open the app, in their own file or a subflow: a fresh start would hide a lost form', () => {
  for (const f of ['kept', 'large', 'normal', 'calm-open', 'calm-large', 'calm-normal']) {
    const r = spawnSync('bash', ['-c', `${body('flow_opens_app')}flow_opens_app e2e/mobile/STORY-001-text-size-${f}.yaml`], { cwd: new URL('../..', import.meta.url) });
    assert.equal(r.status, 1, f);
  }
  const open = spawnSync('bash', ['-c', `${body('flow_opens_app')}flow_opens_app e2e/mobile/STORY-001-text-size-open.yaml`], { cwd: new URL('../..', import.meta.url) });
  assert.equal(open.status, 0);
});
