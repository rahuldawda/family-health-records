// Nightly branch ledger (docs/CI.md "Branch ledger", docs/team/TEAM_LEAD.md "Branches and PRs"). Read-only against the GitHub REST API.
// Lists: (1) every branch other than the default branch with no open PR, (2) every open PR whose head has had no commit for more than
// STALE_DAYS (2), (3) every open PR older than OLD_DAYS (3). No PR number is hard-coded: everything comes from the API.
// Usage (the scheduled `branch-ledger` job): GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/repo node scripts/ci/branch-ledger.mjs [--body-file f]
// Writes the table to $GITHUB_STEP_SUMMARY, the issue body to --body-file, and `findings=<n>` to $GITHUB_OUTPUT. Exit 0 whatever it finds;
// exit 1 only when the API cannot be read (a ledger that cannot read must not look like a clean ledger).
import { appendFileSync, writeFileSync } from 'node:fs';

export const STALE_DAYS = 2;
export const OLD_DAYS = 3;
const DAY = 86_400_000;
const days = (from, now) => Math.floor((now - Date.parse(from)) / DAY);

/**
 * Pure core.
 * @param {{defaultBranch: string, now: number, branches: {name: string, date?: string}[],
 *          prs: {number: number, title: string, user?: string, draft?: boolean, createdAt: string, headRef: string, headSha: string, headDate?: string}[]}} d
 */
export function buildLedger({ defaultBranch, now, branches, prs }) {
  const withPr = new Set(prs.map((p) => p.headRef));
  const noPr = branches
    .filter((b) => b.name !== defaultBranch && !withPr.has(b.name))
    .map((b) => ({ name: b.name, lastCommit: b.date ?? null, idleDays: b.date ? days(b.date, now) : null }))
    .sort((a, b) => (b.idleDays ?? -1) - (a.idleDays ?? -1) || a.name.localeCompare(b.name));
  const stale = prs
    .filter((p) => p.headDate && now - Date.parse(p.headDate) > STALE_DAYS * DAY)
    .map((p) => ({ number: p.number, title: p.title, user: p.user, draft: Boolean(p.draft), idleDays: days(p.headDate, now) }))
    .sort((a, b) => b.idleDays - a.idleDays || a.number - b.number);
  const old = prs
    .filter((p) => now - Date.parse(p.createdAt) > OLD_DAYS * DAY)
    .map((p) => ({ number: p.number, title: p.title, user: p.user, draft: Boolean(p.draft), ageDays: days(p.createdAt, now) }))
    .sort((a, b) => b.ageDays - a.ageDays || a.number - b.number);
  return { noPr, stale, old, findings: noPr.length + stale.length + old.length };
}

const cell = (s) => String(s ?? '').replace(/[|\r\n]/g, ' ').slice(0, 100);

export function renderMarkdown(l, { repo = '', defaultBranch = 'main' } = {}) {
  const pr = (n) => (repo ? `[#${n}](https://github.com/${repo}/pull/${n})` : `#${n}`);
  const out = [`### Branch ledger`, ''];
  if (l.findings === 0) return [...out, 'Nothing to report: every branch has an open PR, and no open PR is idle or old.', ''].join('\n');
  out.push(`**${l.findings} item(s).** An open PR older than ${OLD_DAYS} days is finished, split or closed with a reason; a branch without a PR gets one or is deleted.`, '');
  out.push(`#### Branches other than \`${defaultBranch}\` with no open PR (${l.noPr.length})`, '');
  if (l.noPr.length) { out.push('| Branch | Last commit | Idle days |', '| --- | --- | ---: |'); for (const b of l.noPr) out.push(`| \`${cell(b.name)}\` | ${b.lastCommit ?? 'unknown'} | ${b.idleDays ?? '?'} |`); } else out.push('None.');
  out.push('', `#### Open PRs with no commit for more than ${STALE_DAYS} days (${l.stale.length})`, '');
  if (l.stale.length) { out.push('| PR | Title | Author | Idle days |', '| --- | --- | --- | ---: |'); for (const p of l.stale) out.push(`| ${pr(p.number)}${p.draft ? ' (draft)' : ''} | ${cell(p.title)} | ${cell(p.user)} | ${p.idleDays} |`); } else out.push('None.');
  out.push('', `#### Open PRs older than ${OLD_DAYS} days (${l.old.length})`, '');
  if (l.old.length) { out.push('| PR | Title | Author | Age (days) |', '| --- | --- | --- | ---: |'); for (const p of l.old) out.push(`| ${pr(p.number)}${p.draft ? ' (draft)' : ''} | ${cell(p.title)} | ${cell(p.user)} | ${p.ageDays} |`); } else out.push('None.');
  return [...out, ''].join('\n');
}

// ---- the API side (not unit-tested; the unit test feeds buildLedger fake data)
async function api(path, token, fetchImpl = fetch) {
  const res = await fetchImpl(`https://api.github.com${path}`, { headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' } });
  if (!res.ok) throw new Error(`GitHub API ${res.status} for ${path.split('?')[0]}`);
  return res.json();
}
async function pages(path, token, fetchImpl) {
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const batch = await api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`, token, fetchImpl);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

export async function collect({ repo, token, now = Date.now(), fetchImpl = fetch }) {
  const info = await api(`/repos/${repo}`, token, fetchImpl);
  const defaultBranch = info.default_branch;
  const rawBranches = await pages(`/repos/${repo}/branches`, token, fetchImpl);
  const rawPrs = await pages(`/repos/${repo}/pulls?state=open`, token, fetchImpl);
  const commitDate = async (sha) => (await api(`/repos/${repo}/commits/${sha}`, token, fetchImpl)).commit.committer.date;
  const dates = new Map();
  const need = new Set([...rawBranches.map((b) => b.commit.sha), ...rawPrs.map((p) => p.head.sha)]);
  for (const sha of need) dates.set(sha, await commitDate(sha).catch(() => undefined));
  const branches = rawBranches.map((b) => ({ name: b.name, date: dates.get(b.commit.sha) }));
  const prs = rawPrs.map((p) => ({ number: p.number, title: p.title, user: p.user?.login, draft: p.draft, createdAt: p.created_at, headRef: p.head.ref, headSha: p.head.sha, headDate: dates.get(p.head.sha) }));
  return { defaultBranch, now, branches, prs };
}

if (import.meta.main) {
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) { console.error('branch-ledger: GITHUB_REPOSITORY and GITHUB_TOKEN are required'); process.exit(1); }
  const bodyFile = process.argv.includes('--body-file') ? process.argv[process.argv.indexOf('--body-file') + 1] : undefined;
  try {
    const data = await collect({ repo, token });
    const ledger = buildLedger(data);
    const md = renderMarkdown(ledger, { repo, defaultBranch: data.defaultBranch });
    console.log(md);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
    if (bodyFile) writeFileSync(bodyFile, `${md}\nUpdated by the nightly CI run: ${process.env.GITHUB_SERVER_URL ?? 'https://github.com'}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID ?? ''}\n`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `findings=${ledger.findings}\n`);
  } catch (e) {
    console.error(`::error title=Branch ledger could not read the GitHub API::${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
