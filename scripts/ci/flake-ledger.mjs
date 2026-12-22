// Nightly flake ledger (docs/CI.md, "Flake ledger"). Counts, over the last 24 hours of CI runs, the retries that scripts/ci/retry.sh and
// start-supabase.sh absorbed (annotations titled `fhr-flake` and the named supabase/maestro warnings) and the failed jobs whose failure
// annotations look like infrastructure, so flakes are counted and visible instead of silently absorbed. Read-only (actions, checks: read).
// Usage: GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/repo node scripts/ci/flake-ledger.mjs [--hours 24]
import { appendFileSync } from 'node:fs';

/** Retry annotations: title -> ledger label. `fhr-flake` is retry.sh (its message carries label= and class=). */
export const RETRY_TITLES = {
  'Registry data limit in supabase start': 'supabase-start registry limit',
  'Port bind failed in supabase start': 'supabase-start port bind',
  'Maestro did not start': 'maestro start-retry',
  'Maestro driver connection lost': 'maestro driver-lost retry',
  'adb device recovered': 'adb device recovery',
};
/** Infrastructure failure classes, first match wins. Test assertion failures never match these. */
export const FAILURE_CLASSES = [
  ['registry-limit', /Data limit exceeded|toomanyrequests/i],
  ['port-bind', /address already in use|failed to bind host port/i],
  ['network', /ECONNRESET|ETIMEDOUT|EAI_AGAIN|Could not resolve host|Connection (reset|timed out)|Read timed out|returned error: (429|5\d\d)|ERR_PNPM_FETCH|TLS handshake timeout/i],
  ['runner-lost', /runner has received a shutdown signal|lost communication with the server|The operation was canceled|No space left on device/i],
  // functions-log-report.sh writes this annotation only when the functions server log holds such a line (a worker retired or out of wall-clock time; early termination is routine under per_worker, WorkerAlreadyRetired is the race; main run 50623788845)
  ['edge-runtime-stall', /Edge runtime workers terminated|WorkerAlreadyRetired/i],
  ['function-cold-start', /did not answer within|worker boot error|HTTP 50[234]/i],
  ['stand-in-or-auth-start', /stand-in provider did not start|stand-in not reachable|Auth did not become healthy/i],
  ['maestro-driver', /Maestro did not start|Maestro driver connection lost|driver never started|adb: device offline|adb device not recovered/i],
  ['emulator-boot', /sys\.boot_completed|emulator.*(timed out|did not boot)/i],
];

export function classifyFailure(text) {
  for (const [name, re] of FAILURE_CLASSES) if (re.test(text)) return name;
  return null;
}

/** @param {{id:number, event:string, jobs:{name:string, conclusion:string|null, annotations:{title?:string, message?:string, level?:string}[]}[]}[]} runs */
export function summarise(runs) {
  const retries = new Map();     // label -> count
  const infra = new Map();       // class -> [job names]
  const unclassified = [];       // failed jobs nobody can call infrastructure
  let jobs = 0, jobsWithRetry = 0, failed = 0;
  for (const run of runs) {
    for (const job of run.jobs) {
      if (job.conclusion === 'skipped' || job.conclusion === 'cancelled') continue;
      jobs++;
      let had = false;
      for (const a of job.annotations ?? []) {
        let label = null;
        if (a.title === 'fhr-flake') label = /label=(\S+)/.exec(a.message ?? '')?.[1] ?? 'unlabelled';
        else if (a.title && RETRY_TITLES[a.title]) label = RETRY_TITLES[a.title];
        if (label) { retries.set(label, (retries.get(label) ?? 0) + 1); had = true; }
      }
      if (had) jobsWithRetry++;
      if (job.conclusion === 'failure') {
        failed++;
        const text = (job.annotations ?? []).filter((a) => a.level === 'failure').map((a) => `${a.title ?? ''} ${a.message ?? ''}`).join('\n');
        const cls = classifyFailure(text);
        if (cls) infra.set(cls, [...(infra.get(cls) ?? []), `${job.name} (run ${run.id})`]);
        else unclassified.push(`${job.name} (run ${run.id}, ${run.event})`);
      }
    }
  }
  return { runs: runs.length, jobs, jobsWithRetry, failed, retries, infra, unclassified };
}

export function renderMarkdown(s, hours = 24) {
  const n = [...s.retries.values()].reduce((a, b) => a + b, 0);
  const infraN = [...s.infra.values()].reduce((a, b) => a + b.length, 0);
  const out = [`### Flake ledger, last ${hours} h`, '', `${s.runs} run(s), ${s.jobs} job(s). **${n} retry(ies) absorbed** in ${s.jobsWithRetry} job(s); **${infraN} failed job(s) classified as infrastructure**; ${s.unclassified.length} failed job(s) not classified (treat those as real until shown otherwise).`, ''];
  out.push('| Retry (what was retried) | Count |', '| --- | ---: |');
  if (s.retries.size) for (const [k, v] of [...s.retries].sort((a, b) => b[1] - a[1])) out.push(`| ${k} | ${v} |`); else out.push('| none | 0 |');
  out.push('', '| Infrastructure failure class | Jobs |', '| --- | --- |');
  if (s.infra.size) for (const [k, v] of s.infra) out.push(`| ${k} | ${v.join('; ')} |`); else out.push('| none | |');
  if (s.unclassified.length) out.push('', `Not classified: ${s.unclassified.join('; ')}`);
  out.push('', 'A label that keeps appearing is a dependency or a harness step to fix, not to keep retrying (docs/CI.md, "Retries").', '');
  return out.join('\n');
}

// ---- API side
async function api(path, token, fetchImpl = fetch) {
  const res = await fetchImpl(`https://api.github.com${path}`, { headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' } });
  if (!res.ok) throw new Error(`GitHub API ${res.status} for ${path.split('?')[0]}`);
  return res.json();
}
export async function collect({ repo, token, hours = 24, now = Date.now(), fetchImpl = fetch }) {
  const since = new Date(now - hours * 3_600_000).toISOString();
  const list = await api(`/repos/${repo}/actions/runs?created=%3E%3D${since}&per_page=100`, token, fetchImpl);
  const runs = [];
  for (const r of list.workflow_runs ?? []) {
    if (r.name !== 'ci') continue;
    const j = await api(`/repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`, token, fetchImpl);
    const jobs = [];
    for (const job of j.jobs ?? []) {
      let annotations = [];
      if (job.conclusion !== 'skipped' && job.check_run_url) {
        annotations = (await api(`${new URL(job.check_run_url).pathname}/annotations?per_page=100`, token, fetchImpl).catch(() => []))
          .map((a) => ({ title: a.title, message: a.message, level: a.annotation_level }));
      }
      jobs.push({ name: job.name, conclusion: job.conclusion, annotations });
    }
    runs.push({ id: r.id, event: r.event, jobs });
  }
  return runs;
}

if (import.meta.main) {
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN;
  if (!repo || !token) { console.error('flake-ledger: GITHUB_REPOSITORY and GITHUB_TOKEN are required'); process.exit(1); }
  const hours = process.argv.includes('--hours') ? Number(process.argv[process.argv.indexOf('--hours') + 1]) : 24;
  try {
    const md = renderMarkdown(summarise(await collect({ repo, token, hours })), hours);
    console.log(md);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
  } catch (e) {
    console.error(`::error title=Flake ledger could not read the GitHub API::${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
