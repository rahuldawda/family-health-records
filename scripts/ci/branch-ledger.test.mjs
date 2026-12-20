// Self-test for scripts/ci/branch-ledger.mjs with fake API data. Run: node --test scripts/ci/branch-ledger.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLedger, collect, renderMarkdown } from './branch-ledger.mjs';

const now = Date.parse('2026-12-20T12:00:00Z');
const ago = (d) => new Date(now - d * 86_400_000).toISOString();
const branches = [
  { name: 'main', date: ago(0) },
  { name: 'feat/has-pr', date: ago(1) },
  { name: 'feat/orphan-old', date: ago(9) },
  { name: 'fix/orphan-new', date: ago(0.5) },
  { name: 'feat/idle-pr', date: ago(2.5) },
  { name: 'feat/old-pr', date: ago(0.2) },
];
const prs = [
  { number: 101, title: 'fresh', user: 'a', createdAt: ago(1), headRef: 'feat/has-pr', headSha: 's1', headDate: ago(1) },
  { number: 202, title: 'idle', user: 'b', createdAt: ago(2.8), headRef: 'feat/idle-pr', headSha: 's2', headDate: ago(2.5) },
  { number: 303, title: 'old but active | pipe', user: 'c', draft: true, createdAt: ago(4), headRef: 'feat/old-pr', headSha: 's3', headDate: ago(0.2) },
];
const l = buildLedger({ defaultBranch: 'main', now, branches, prs });

test('branches with no open PR: not the default branch, not a PR head, oldest first', () => {
  assert.deepEqual(l.noPr.map((b) => b.name), ['feat/orphan-old', 'fix/orphan-new']);
  assert.equal(l.noPr[0].idleDays, 9);
});
test('open PR with no commit for more than 2 days', () => assert.deepEqual(l.stale.map((p) => p.number), [202]));
test('open PR older than 3 days (activity does not matter)', () => assert.deepEqual(l.old.map((p) => p.number), [303]));
test('exactly 2 days idle and exactly 3 days old are not listed yet', () => {
  const r = buildLedger({ defaultBranch: 'main', now, branches: [], prs: [{ number: 1, title: 't', createdAt: ago(3), headRef: 'x', headSha: 's', headDate: ago(2) }] });
  assert.equal(r.findings, 0);
});
test('a PR whose head date is unknown is not called stale', () => {
  const r = buildLedger({ defaultBranch: 'main', now, branches: [], prs: [{ number: 1, title: 't', createdAt: ago(1), headRef: 'x', headSha: 's' }] });
  assert.equal(r.stale.length, 0);
});
test('findings is the sum, and a clean ledger says so', () => {
  assert.equal(l.findings, 4);
  const clean = buildLedger({ defaultBranch: 'main', now, branches: [{ name: 'main' }], prs: [] });
  assert.equal(clean.findings, 0);
  assert.match(renderMarkdown(clean), /Nothing to report/);
});
test('markdown links PRs, marks drafts and cannot be broken by a pipe in a title', () => {
  const md = renderMarkdown(l, { repo: 'o/r' });
  assert.match(md, /\[#303\]\(https:\/\/github.com\/o\/r\/pull\/303\) \(draft\)/);
  assert.match(md, /old but active {3}pipe/);
  assert.match(md, /`feat\/orphan-old`/);
});
test('collect reads branches, open PRs and commit dates through the API, with pagination off for short pages', async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    const p = new URL(url).pathname; calls.push(p);
    const body = p === '/repos/o/r' ? { default_branch: 'trunk' }
      : p === '/repos/o/r/branches' ? [{ name: 'trunk', commit: { sha: 'a' } }, { name: 'x', commit: { sha: 'b' } }]
      : p === '/repos/o/r/pulls' ? []
      : { commit: { committer: { date: ago(5) } } };
    return { ok: true, status: 200, json: async () => body };
  };
  const d = await collect({ repo: 'o/r', token: 't', now, fetchImpl });
  assert.equal(d.defaultBranch, 'trunk');
  assert.deepEqual(buildLedger(d).noPr.map((b) => b.name), ['x']);
});
test('an unreadable API fails loudly instead of returning an empty ledger', async () => {
  await assert.rejects(collect({ repo: 'o/r', token: 't', fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({}) }) }), /GitHub API 403/);
});
