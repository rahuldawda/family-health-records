// node --test scripts/ci/last-green.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { JOBS, decide } from './changes.mjs';
import { lastGreen, pickGreen } from './last-green.mjs';
import { releaseGreen } from './release-green.mjs';

const sha = (c) => c.repeat(40);
const run = (id, c, conclusion = 'success', extra = {}) => ({ id, head_sha: sha(c), head_branch: 'main', event: 'push', conclusion, ...extra });
const green = () => JOBS.map((name) => ({ name, conclusion: 'success' }));
const jobsOf = (byId) => async (id) => byId[id] ?? green();
const yes = () => true;

test('no run at all, or none that is green: no base, so everything runs', async () => {
  assert.equal(await pickGreen([], JOBS, jobsOf({}), yes), null);
  assert.equal(await pickGreen([run(1, 'a', 'failure'), run(2, 'b', 'cancelled'), run(3, 'c', null)], JOBS, jobsOf({}), yes), null);
});

test('red main in between: the base is the older green commit, so the red commit is judged again', async () => {
  const runs = [run(3, 'c', 'failure'), run(2, 'b', 'failure'), run(1, 'a')];
  assert.equal(await pickGreen(runs, JOBS, jobsOf({}), yes), sha('a'));
});

test('a successful run that lacks one required job, or has one skipped, is not green', async () => {
  const skipped = green().map((j) => (j.name === 'android' ? { ...j, conclusion: 'skipped' } : j));
  const missing = green().filter((j) => j.name !== 'web-e2e');
  assert.equal(await pickGreen([run(3, 'c'), run(2, 'b'), run(1, 'a')], JOBS, jobsOf({ 3: skipped, 2: missing }), yes), sha('a'));
});

test('a commit that is not an ancestor, another branch and a pull_request run do not count', async () => {
  const runs = [run(4, 'd'), run(3, 'c', 'success', { head_branch: 'x' }), run(2, 'b', 'success', { event: 'pull_request' }), run(1, 'a')];
  assert.equal(await pickGreen(runs, JOBS, jobsOf({}), (s) => s !== sha('d')), sha('a'));
});

const packages = [{ name: '@fhr/web', path: 'apps/web' }];
const ran = (r) => JOBS.filter((j) => r.run[j]);

test('docs-only since the last green run: only the always-on jobs', () => {
  assert.deepEqual(ran(decide(['docs/CI.md', 'README.md'], packages, [])), ['lint-types', 'security']);
});

test('lockfile, workflow or CI script change since the last green run: everything', () => {
  for (const f of ['pnpm-lock.yaml', '.github/workflows/ci.yml', '.github/actions/setup/action.yml', 'scripts/ci/last-green.mjs']) {
    assert.deepEqual(ran(decide(['docs/CI.md', f], packages, [])), JOBS, f);
  }
});

async function withApi(handler, body) {
  const seen = [];
  const server = createServer((req, res) => {
    seen.push(req.url);
    const [status, data] = handler(req.url);
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(data));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    await body({ GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`, GITHUB_REPOSITORY: 'o/r', GH_TOKEN: 'test', GITHUB_SHA: sha('a') }, seen);
  } finally {
    server.close();
  }
}
const api = (runs) => (url) => (url.includes('/jobs?') ? [200, { jobs: green() }] : [200, { workflow_runs: runs }]);

test('the lookup asks for successful ci.yml runs on main and returns the green commit', async () => {
  await withApi(api([run(1, 'a')]), async (env, seen) => {
    assert.equal(await lastGreen(JOBS, yes, env), sha('a'));
    assert.match(seen[0], /\/repos\/o\/r\/actions\/workflows\/ci\.yml\/runs\?branch=main&status=success/);
  });
});

test('a failing lookup throws (changes.mjs then runs everything, the release stops)', async () => {
  await withApi(() => [403, {}], async (env) => {
    await assert.rejects(lastGreen(JOBS, yes, env), /403/);
    await assert.rejects(releaseGreen(env), /403/);
  });
  await assert.rejects(lastGreen(JOBS, yes, {}), /needed/);
});

test('release: a commit with no run of its own is not released, even when an older commit is green', async () => {
  await withApi(api([]), async (env, seen) => {
    assert.equal(await releaseGreen(env), false);
    assert.match(seen[0], new RegExp(`head_sha=${sha('a')}`));
  });
  await withApi(api([run(1, 'b')]), async (env) => assert.equal(await releaseGreen(env), false));
});

test('release: a green push run alone is refused, since it may have tested only what changed', async () => {
  await withApi(api([run(1, 'a')]), async (env) => assert.equal(await releaseGreen(env), false));
});

test('release: a green manual or nightly run of this commit on main is accepted', async () => {
  for (const event of ['workflow_dispatch', 'schedule']) {
    await withApi(api([run(2, 'a'), run(1, 'a', 'success', { event })]), async (env) => assert.equal(await releaseGreen(env), true, event));
  }
});

test('release: a green manual run on another branch is refused', async () => {
  await withApi(api([run(1, 'a', 'success', { event: 'workflow_dispatch', head_branch: 'fix/x' })]), async (env) => assert.equal(await releaseGreen(env), false));
});

test('release: only the newest full run of the commit is judged', async () => {
  const full = (id, hour, conclusion, event = 'workflow_dispatch') => run(id, 'a', conclusion, { event, created_at: `2026-12-23T${hour}:00:00Z` });
  const judged = async (runs) => {
    let answer;
    await withApi(api(runs), async (env) => { answer = await releaseGreen(env); });
    return answer;
  };
  // listed oldest first on purpose: the start time decides, not the order of the list
  assert.equal(await judged([full(1, '08', 'success'), full(2, '09', 'failure', 'schedule')]), false, 'newer red');
  assert.equal(await judged([full(1, '08', 'success'), full(2, '09', null)]), false, 'newer still running');
  assert.equal(await judged([full(1, '08', 'failure', 'schedule'), full(2, '09', 'success')]), true, 'newer green after red');
  // an old run that is run again counts from its new start
  assert.equal(await judged([{ ...full(1, '08', 'failure'), run_started_at: '2026-12-23T10:00:00Z' }, full(2, '09', 'success')]), false, 're-run of an older run, red');
  // a newer push run changes nothing
  assert.equal(await judged([full(1, '08', 'success'), run(2, 'a', 'failure', { created_at: '2026-12-23T09:00:00Z' })]), true, 'newer push run');
});
