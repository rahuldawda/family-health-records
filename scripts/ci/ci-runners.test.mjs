// node --test scripts/ci/ci-runners.test.mjs
// Which runs and jobs take a runner (docs/CI.md, "One main run at a time" and "Affected-only jobs"), read from the workflow text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../../.github/workflows/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ci = read('ci.yml');
const job = (name) => {
  const start = ci.indexOf(`\n  ${name}:\n`);
  assert.ok(start >= 0, name);
  const rest = ci.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z0-9-]+:\n|\n {2}# /);
  return next < 0 ? rest : rest.slice(0, next + 1);
};

test('main pushes share one group and a started run is not cancelled; nightly and manual runs keep their own', () => {
  assert.ok(ci.includes("group: ci-${{ github.workflow }}-${{ github.event.pull_request.number || (github.event_name == 'push' && 'main') || github.run_id }}\n"));
  assert.ok(ci.includes("cancel-in-progress: ${{ github.event_name == 'pull_request' }}\n"));
});

test('a push to main is judged against the last green run, with history, and only reads', () => {
  const changes = job('changes');
  assert.match(changes, /push\) node scripts\/ci\/changes\.mjs --since-last-green ;;/);
  assert.match(changes, /\*\) node scripts\/ci\/changes\.mjs --all ;;/);
  assert.match(changes, /fetch-depth: \$\{\{ github\.event_name == 'push' && '0' \|\| '2' \}\}/);
  assert.match(changes, /permissions:\n {6}contents: read\n {6}actions: read[^\n]*\n {4}outputs:/);
  assert.match(read('release.yml'), /run: node scripts\/ci\/release-green\.mjs/);
});

test('a manual run on main takes every Android flow, ticked or not: a release accepts it', () => {
  for (const [name, input] of [['DESIGN_SCREENS', 'design_screens'], ['RUN_NIGHTLY', 'nightly_flows']]) {
    const line = ci.split('\n').find((l) => l.trim().startsWith(`${name}: \${{`));
    assert.ok(line?.includes(`(github.event_name == 'workflow_dispatch' && (inputs.${input} || github.ref == 'refs/heads/main'))`), name);
    assert.ok(line.includes("github.event_name == 'schedule'"), name);
  }
});

test('the failure summary takes a runner only when a job failed', () => {
  assert.match(job('pr-failure-summary'), /if: \$\{\{ always\(\) && github\.event_name == 'pull_request' && contains\(needs\.\*\.result, 'failure'\) \}\}/);
});

test('web-e2e shards are skipped as a job when not affected; an unknown answer runs them', () => {
  assert.match(job('web-e2e-shard'), /\n {4}if: \$\{\{ !cancelled\(\) && needs\.changes\.outputs\.web_e2e != 'false' \}\}\n/);
});

test('the required web-e2e check always reports and passes only for green shards or a proven "not affected"', () => {
  const block = job('web-e2e');
  assert.match(block, /\n {4}if: \$\{\{ always\(\) \}\}\n/);
  const script = block.slice(block.indexOf('run: |\n') + 7).split('\n').map((l) => l.slice(10)).join('\n');
  const exit = (CHANGES, AFFECTED, SHARDS) => spawnSync('bash', ['-eo', 'pipefail', '-c', script], { env: { PATH: process.env.PATH, CHANGES, AFFECTED, SHARDS, REASON: 'r', GITHUB_STEP_SUMMARY: '/dev/null' } }).status;
  assert.equal(exit('success', 'true', 'success'), 0);
  assert.equal(exit('success', 'false', 'skipped'), 0);
  assert.equal(exit('failure', '', 'success'), 0); // changes failed: every shard ran, their result decides
  for (const [c, a, s] of [['success', 'true', 'failure'], ['success', 'true', 'skipped'], ['success', 'true', 'cancelled'], ['failure', 'false', 'skipped'], ['cancelled', '', 'skipped'], ['success', '', 'skipped']]) {
    assert.notEqual(exit(c, a, s), 0, `${c} ${a} ${s}`);
  }
});

test('no CodeQL analyze step sends its database to GitHub: that optional step hung a main run', () => {
  const steps = readdirSync(new URL('../../.github/workflows/', import.meta.url)).filter((f) => /\.ya?ml$/.test(f)).flatMap((f) => read(f).split(/\n {6}- /)).filter((s) => s.includes('uses: github/codeql-action/analyze@'));
  assert.ok(steps.length > 0);
  for (const step of steps) assert.match(step, /\n {8}with:\n(?: {10}.*\n)*? {10}upload-database: false(?:\n|$)/);
});
