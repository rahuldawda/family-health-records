// Static checks on scripts/ci/run-maestro.sh, which only runs on an emulator. Run: node --test scripts/ci/run-maestro.test.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
