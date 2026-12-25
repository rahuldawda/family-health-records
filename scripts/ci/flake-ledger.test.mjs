// Self-test for scripts/ci/flake-ledger.mjs with fake API data. Run: node --test scripts/ci/flake-ledger.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyFailure, collect, CONCURRENCY, renderMarkdown, summarise } from './flake-ledger.mjs';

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
  // routine early terminations (job 158143203371: 0 and 66) say nothing about why the job failed
  assert.equal(classifyFailure('Edge runtime workers terminated WorkerAlreadyRetired=0 early-termination=66 in the functions server log (WorkerAlreadyRetired is the real signal)'), null);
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

// A fake of the three endpoints collect() reads. `runs` runs, each with three jobs: one with an annotation, one without, one cancelled.
function fakeApi({ runs = 1, total = runs, failAnnotations = 0 } = {}) {
  const calls = [];
  let inFlight = 0, peak = 0, failures = 0;
  const fetchImpl = async (url) => {
    const u = new URL(url);
    calls.push(u.pathname);
    peak = Math.max(peak, ++inFlight);
    await new Promise((r) => setImmediate(r));
    inFlight--;
    const reply = (status, body) => ({ ok: status === 200, status, json: async () => body, headers: { get: () => '0' } });
    const page = Number(u.searchParams.get('page'));
    if (u.pathname.endsWith('/workflows/ci.yml/runs')) {
      const all = Array.from({ length: runs }, (_, i) => ({ id: i + 1, event: 'pull_request', check_suite_id: 1000 + i }));
      return reply(200, { total_count: total, workflow_runs: all.slice((page - 1) * 100, page * 100) });
    }
    const suite = /check-suites\/(\d+)\/check-runs$/.exec(u.pathname)?.[1];
    if (suite) {
      const job = (n, conclusion, count) => ({ id: Number(suite) * 10 + n, name: `job${n}`, conclusion, output: { annotations_count: count } });
      return reply(200, { total_count: 3, check_runs: [job(1, 'success', 1), job(2, 'success', 0), job(3, 'cancelled', 2)] });
    }
    if (u.pathname.endsWith('/annotations')) {
      if (failures++ < failAnnotations) return reply(failAnnotations === 1 ? 502 : 403, {});
      return reply(200, [{ title: 'fhr-flake', message: 'label=apt-update', annotation_level: 'warning' }]);
    }
    return reply(404, {});
  };
  return { calls, fetchImpl, peak: () => peak };
}

test('collect reads every page of runs, and annotations only where a counted job has some', async () => {
  const fake = fakeApi({ runs: 230 });
  const r = await collect({ repo: 'o/r', token: 't', fetchImpl: fake.fetchImpl });
  assert.equal(r.runs.length, 230);
  assert.equal(r.missing, 0);
  assert.equal(r.requests, 3 + 230 + 230); // 3 list pages, 1 per run, 1 per annotated job: none for the other two jobs
  assert.equal(fake.calls.filter((p) => p.endsWith('/annotations')).length, 230);
  assert.equal(summarise(r.runs).retries.get('apt-update'), 230);
  assert.ok(fake.peak() > 1 && fake.peak() <= CONCURRENCY, `peak ${fake.peak()}`);
});
test('runs the API will not list are reported, not silently dropped', async () => {
  const r = await collect({ repo: 'o/r', token: 't', fetchImpl: fakeApi({ runs: 2, total: 5 }).fetchImpl });
  assert.equal(r.missing, 3);
  assert.match(renderMarkdown(summarise(r.runs), 24, r.missing), /\*\*Incomplete:\*\* 3 older run/);
});
test('a server error is retried once; a refused annotation read fails the ledger instead of counting zero', async () => {
  const once = await collect({ repo: 'o/r', token: 't', fetchImpl: fakeApi({ failAnnotations: 1 }).fetchImpl });
  assert.equal(summarise(once.runs).retries.get('apt-update'), 1);
  await assert.rejects(collect({ repo: 'o/r', token: 't', fetchImpl: fakeApi({ failAnnotations: 9 }).fetchImpl }), /GitHub API 403 .*check-runs/);
});

test('a Maestro driver start-up retry is counted under its own label, and one that could not be retried is infrastructure', () => {
  const r = summarise([{ id: 9, event: 'pull_request', jobs: [{ name: 'android', conclusion: 'success', annotations: [{ title: 'Maestro driver did not start up', message: 'F', level: 'warning' }] }] }]);
  assert.equal(r.retries.get('maestro driver-startup retry'), 1);
  const refused = { title: 'Maestro driver retries used up', message: 'F (english boot): Maestro did not start; not retried', level: 'failure' };
  const spent = summarise([{ id: 10, event: 'pull_request', jobs: [{ name: 'android', conclusion: 'failure', annotations: [refused] }] }]);
  assert.equal(spent.retries.size, 0); // a flow that was not run again is not counted as a retry
  assert.deepEqual([...spent.infra.keys()], ['maestro-driver']);
  assert.equal(classifyFailure('Maestro driver retries used up F (english boot): not retried'), 'maestro-driver');
});
