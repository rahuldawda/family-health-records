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
  'Maestro driver did not start up': 'maestro driver-startup retry',
  'adb device recovered': 'adb device recovery',
};
/** Infrastructure failure classes, first match wins. Test assertion failures never match these. */
export const FAILURE_CLASSES = [
  ['registry-limit', /Data limit exceeded|toomanyrequests/i],
  ['port-bind', /address already in use|failed to bind host port/i],
  ['network', /ECONNRESET|ETIMEDOUT|EAI_AGAIN|Could not resolve host|Connection (reset|timed out)|Read timed out|returned error: (429|5\d\d)|ERR_PNPM_FETCH|TLS handshake timeout/i],
  ['runner-lost', /runner has received a shutdown signal|lost communication with the server|The operation was canceled|No space left on device/i],
  // functions-log-report.sh annotates every failed job whose functions log holds either line, and `early termination` is routine under per_worker (30 to 70 a run).
  // So only a WorkerAlreadyRetired count above zero is a signal (main run 50623788845); the annotation's title alone is not.
  ['edge-runtime-stall', /WorkerAlreadyRetired=[1-9]/],
  ['function-cold-start', /did not answer within|worker boot error|HTTP 50[234]/i],
  ['stand-in-or-auth-start', /stand-in provider did not start|stand-in not reachable|Auth did not become healthy/i],
  ['maestro-driver', /Maestro did not start|Maestro driver connection lost|Maestro driver did not start up|Maestro driver retries used up|driver never started|adb: device offline|adb device not recovered/i],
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

export function renderMarkdown(s, hours = 24, missing = 0) {
  const n = [...s.retries.values()].reduce((a, b) => a + b, 0);
  const infraN = [...s.infra.values()].reduce((a, b) => a + b.length, 0);
  const out = [`### Flake ledger, last ${hours} h`, '', `${s.runs} run(s), ${s.jobs} job(s). **${n} retry(ies) absorbed** in ${s.jobsWithRetry} job(s); **${infraN} failed job(s) classified as infrastructure**; ${s.unclassified.length} failed job(s) not classified (treat those as real until shown otherwise).`, ''];
  if (missing) out.push(`**Incomplete:** ${missing} older run(s) in this window were not read (the API lists at most 1,000 per search).`, '');
  out.push('| Retry (what was retried) | Count |', '| --- | ---: |');
  if (s.retries.size) for (const [k, v] of [...s.retries].sort((a, b) => b[1] - a[1])) out.push(`| ${k} | ${v} |`); else out.push('| none | 0 |');
  out.push('', '| Infrastructure failure class | Jobs |', '| --- | --- |');
  if (s.infra.size) for (const [k, v] of s.infra) out.push(`| ${k} | ${v.join('; ')} |`); else out.push('| none | |');
  if (s.unclassified.length) out.push('', `Not classified: ${s.unclassified.join('; ')}`);
  out.push('', 'A label that keeps appearing is a dependency or a harness step to fix, not to keep retrying (docs/CI.md, "Retries").', '');
  return out.join('\n');
}

// ---- API side
// Request budget (docs/CI.md, "Flake ledger"): GITHUB_TOKEN may make 1,000 requests an hour per repository. So: one call per run for its jobs
// (the check runs of its check suite carry the annotation count), and annotations are read only where that count is above zero.
export const CONCURRENCY = 8;

async function api(path, { token, fetchImpl, stats }) {
  for (let attempt = 1; ; attempt++) {
    stats.requests++;
    let res, error;
    try {
      res = await fetchImpl(`https://api.github.com${path}`, { headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' }, signal: AbortSignal.timeout(30_000) });
      if (res.ok) return await res.json();
      error = new Error(`GitHub API ${res.status} for ${path.split('?')[0]} (rate limit remaining: ${res.headers?.get('x-ratelimit-remaining') ?? 'unknown'})`);
    } catch (e) {
      error = e;
    }
    // one retry for a server or network error; a 4xx (permission, rate limit) is returned at once
    if (attempt === 2 || (res && !res.ok && res.status < 500)) throw error;
  }
}

/** Every page of a list endpoint that answers `{ total_count, [key]: [...] }`. */
async function pages(path, key, ctx, maxPages = 10) {
  const items = [];
  let total = 0;
  for (let page = 1; page <= maxPages; page++) {
    const body = await api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`, ctx);
    total = body.total_count;
    items.push(...body[key]);
    if (body[key].length < 100 || items.length >= total) break;
  }
  return { items, total };
}

/** `Promise.all` with at most `limit` calls in flight; results keep the input order. */
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i]); }
  }));
  return out;
}

export async function collect({ repo, token, hours = 24, now = Date.now(), fetchImpl = fetch }) {
  const ctx = { token, fetchImpl, stats: { requests: 0 } };
  const since = new Date(now - hours * 3_600_000).toISOString();
  // The API returns at most 1,000 runs for a `created` filter; `missing` says how many were left out, so the ledger never claims a full day it did not read.
  const list = await pages(`/repos/${repo}/actions/workflows/ci.yml/runs?created=%3E%3D${since}`, 'workflow_runs', ctx);
  const runs = await mapLimit(list.items, CONCURRENCY, async (r) => {
    const checks = await pages(`/repos/${repo}/check-suites/${r.check_suite_id}/check-runs`, 'check_runs', ctx);
    return { id: r.id, event: r.event, jobs: checks.items.map((c) => ({ id: c.id, name: c.name, conclusion: c.conclusion, count: c.output?.annotations_count ?? 0, annotations: [] })) };
  });
  // summarise() ignores skipped and cancelled jobs, so their annotations are not read. A read that fails fails the ledger: no silent zero.
  const annotated = runs.flatMap((r) => r.jobs).filter((j) => j.count > 0 && j.conclusion !== 'skipped' && j.conclusion !== 'cancelled');
  await mapLimit(annotated, CONCURRENCY, async (job) => {
    const found = [];
    for (let page = 1; found.length < job.count && page <= 10; page++) {
      const batch = await api(`/repos/${repo}/check-runs/${job.id}/annotations?per_page=100&page=${page}`, ctx);
      found.push(...batch);
      if (batch.length < 100) break;
    }
    job.annotations = found.map((a) => ({ title: a.title, message: a.message, level: a.annotation_level }));
  });
  return { runs, missing: Math.max(0, list.total - list.items.length), requests: ctx.stats.requests };
}

if (import.meta.main) {
  const repo = process.env.GITHUB_REPOSITORY, token = process.env.GITHUB_TOKEN;
  if (!repo || !token) { console.error('flake-ledger: GITHUB_REPOSITORY and GITHUB_TOKEN are required'); process.exit(1); }
  const hours = process.argv.includes('--hours') ? Number(process.argv[process.argv.indexOf('--hours') + 1]) : 24;
  try {
    const started = Date.now();
    const { runs, missing, requests } = await collect({ repo, token, hours });
    const md = renderMarkdown(summarise(runs), hours, missing);
    console.log(md);
    console.log(`flake-ledger: ${requests} API requests in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md}\n`);
  } catch (e) {
    console.error(`::error title=Flake ledger could not read the GitHub API::${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  }
}
