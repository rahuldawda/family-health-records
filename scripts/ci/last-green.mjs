// The commit that a push to main is compared with (docs/CI.md, "Affected-only on main"): the newest run of ci.yml on main in which all eight required jobs
// succeeded, and whose commit is an ancestor of the one being tested. Everything since that commit is then judged, also the commits whose own run failed or
// never ran. No such run, or any error in the lookup, means "run everything" (the caller, changes.mjs, does that).
// Reads the Actions API with the job's token: `actions: read` only.

const MAIN_EVENTS = ['push', 'schedule', 'workflow_dispatch'];

/**
 * @param {{id:number, head_sha:string, head_branch:string, event:string, conclusion:string|null}[]} runs newest first
 * @param {string[]} required names of the jobs that must have succeeded
 * @param {(id:number) => Promise<{name:string, conclusion:string|null}[]>} jobsOf the jobs of a run, latest attempt
 * @param {(sha:string) => boolean} isAncestor whether the commit is an ancestor of the one being tested
 * @param {string[]} events the run events that count
 * @returns {Promise<string|null>}
 */
export async function pickGreen(runs, required, jobsOf, isAncestor, events = MAIN_EVENTS) {
  for (const run of runs) {
    if (run.head_branch !== 'main' || !events.includes(run.event) || run.conclusion !== 'success') continue;
    if (!isAncestor(run.head_sha)) continue;
    const jobs = await jobsOf(run.id);
    if (required.every((name) => jobs.some((j) => j.name === name && j.conclusion === 'success'))) return run.head_sha;
  }
  return null;
}

/** The Actions API of this repository. `env` is the process environment of an Actions step (GITHUB_REPOSITORY, GH_TOKEN, GITHUB_API_URL). */
export function actionsApi(env) {
  if (!env.GITHUB_REPOSITORY || !env.GH_TOKEN) throw new Error('GITHUB_REPOSITORY and GH_TOKEN are needed to read the runs of ci.yml');
  const base = `${env.GITHUB_API_URL || 'https://api.github.com'}/repos/${env.GITHUB_REPOSITORY}/actions`;
  const get = async (path) => {
    const r = await fetch(`${base}${path}`, {
      headers: { authorization: `Bearer ${env.GH_TOKEN}`, accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw new Error(`the Actions API answered ${r.status}`);
    return r.json();
  };
  return { get, jobsOf: async (id) => (await get(`/runs/${id}/jobs?filter=latest&per_page=100`)).jobs };
}

/** pickGreen over the API: the commit of the last green run on main, or null. */
export async function lastGreen(required, isAncestor, env = process.env) {
  const { get, jobsOf } = actionsApi(env);
  const { workflow_runs: runs } = await get('/workflows/ci.yml/runs?branch=main&status=success&per_page=30');
  return pickGreen(runs, required, jobsOf, isAncestor);
}
