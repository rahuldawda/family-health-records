// release.yml: stops a release of a commit that has no green CI (docs/testing/RELEASE_GATES.md; docs/CI.md, "One main run at a time").
// Green means: a FULL run of ci.yml on main for exactly this commit (nightly or manual) that succeeded, with all eight required jobs successful. A push run
// never counts: it tests only what changed since the last green run. Only the NEWEST full run of the commit is judged: an older green run does not count
// while a newer one is red or still running.
// Any error in the lookup stops the release.
import { pathToFileURL } from 'node:url';
import { JOBS } from './changes.mjs';
import { actionsApi, pickGreen } from './last-green.mjs';

const FULL_RUN_EVENTS = ['schedule', 'workflow_dispatch'];

export async function releaseGreen(env = process.env) {
  const sha = env.GITHUB_SHA;
  if (!/^[0-9a-f]{40}$/.test(sha ?? '')) throw new Error('GITHUB_SHA is not a commit id');
  const { get, jobsOf } = actionsApi(env);
  // every status, also queued and running ones
  const { workflow_runs: runs } = await get(`/workflows/ci.yml/runs?branch=main&head_sha=${sha}&per_page=100`);
  const started = (r) => Date.parse(r.run_started_at ?? r.created_at); // a re-run counts from when it was started again
  const [newest] = runs.filter((r) => r.head_sha === sha && r.head_branch === 'main' && FULL_RUN_EVENTS.includes(r.event)).sort((a, b) => started(b) - started(a));
  return newest !== undefined && (await pickGreen([newest], JOBS, jobsOf, (s) => s === sha, FULL_RUN_EVENTS)) === sha;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    if (!(await releaseGreen())) {
      console.log('::error title=CI is not green for this commit::the newest full run (manual or nightly; a push run does not count) of ci.yml on main for this commit is missing, still running, or not green in all required jobs. Run the ci workflow on main (Actions, ci, Run workflow), wait for it to pass, then start the release again.');
      process.exit(1);
    }
    console.log('CI is green for this commit.');
  } catch (e) {
    console.log(`::error title=CI status could not be read::${e.message}`);
    process.exit(1);
  }
}
