// Self-test for scripts/ci/flake-ledger.mjs with fake API data. Run: node --test scripts/ci/flake-ledger.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyFailure, renderMarkdown, summarise } from './flake-ledger.mjs';

const warn = (title, message = '') => ({ title, message, level: 'warning' });
const fail = (message, title = '') => ({ title, message, level: 'failure' });
const runs = [
  { id: 1, event: 'schedule', jobs: [
    { name: 'db', conclusion: 'success', annotations: [warn('fhr-flake', 'label=apt-update class=network matched=ETIMEDOUT (exit 100); retrying once after 15 s')] },
    { name: 'functions', conclusion: 'success', annotations: [warn('Registry data limit in supabase start', 'retrying after 60 s'), warn('fhr-flake', 'label=apt-update class=network matched=EAI_AGAIN')] },
    { name: 'unit', conclusion: 'success', annotations: [] },
    { name: 'golden', conclusion: 'skipped', annotations: [] },
    { name: 'android', conclusion: 'failure', annotations: [fail('Maestro did not start: retried once, failed again'), fail('Process completed with exit code 1.')] },
  ] },
  { id: 2, event: 'push', jobs: [
    { name: 'web-e2e (shard 2/5)', conclusion: 'failure', annotations: [fail('expected 3 to equal 4', 'STORY-067 spec failed')] },
    { name: 'security', conclusion: 'cancelled', annotations: [warn('fhr-flake', 'label=x')] },
  ] },
];
const s = summarise(runs);

test('retries are counted per label, from retry.sh and from the named warnings', () => {
  assert.equal(s.retries.get('apt-update'), 2);
  assert.equal(s.retries.get('supabase-start registry limit'), 1);
  assert.equal(s.jobsWithRetry, 2);
});
test('skipped and cancelled jobs are not counted at all', () => { assert.equal(s.jobs, 5); assert.equal(s.retries.has('x'), false); });
test('a failed job is infrastructure only when its failure annotations say so', () => {
  assert.deepEqual([...s.infra.keys()], ['maestro-driver']);
  assert.deepEqual(s.unclassified, ['web-e2e (shard 2/5) (run 2, push)']);
});
test('an assertion failure is never classified as infrastructure', () => {
  assert.equal(classifyFailure('expected 3 to equal 4'), null);
  assert.equal(classifyFailure('AssertionError: timed out waiting for the button'), null);
  assert.equal(classifyFailure('error from registry: Data limit exceeded'), 'registry-limit');
  assert.equal(classifyFailure('failed to bind host port 0.0.0.0:54322/tcp: address already in use'), 'port-bind');
  assert.equal(classifyFailure('Edge runtime workers terminated WorkerAlreadyRetired=3 early-termination=20 in the functions server log'), 'edge-runtime-stall');
});
test('markdown states the counts and lists what is unclassified', () => {
  const md = renderMarkdown(s);
  assert.match(md, /3 retry\(ies\) absorbed\*\* in 2 job/);
  assert.match(md, /1 failed job\(s\) classified as infrastructure/);
  assert.match(md, /Not classified: web-e2e/);
});
test('a quiet day renders with zero rows', () => assert.match(renderMarkdown(summarise([])), /0 run\(s\), 0 job\(s\)/));

test('a Maestro driver connection retry is counted under its own label', () => {
  const r = summarise([{ id: 9, event: 'pull_request', jobs: [
    { name: 'android', conclusion: 'success', annotations: [warn('Maestro driver connection lost', 'STORY-058 (english boot): gRPC UNAVAILABLE from an adb transport error, not an assertion')] },
  ] }]);
  assert.equal(r.retries.get('maestro driver-lost retry'), 1);
  assert.equal(classifyFailure('Maestro driver connection lost: retried once, failed again'), 'maestro-driver');
});
