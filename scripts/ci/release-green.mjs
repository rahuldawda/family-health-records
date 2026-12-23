// release.yml: stops a release of a commit that has no green CI (docs/testing/RELEASE_GATES.md; docs/CI.md, "One main run at a time").
// Green means: a FULL run of ci.yml on main for exactly this commit (nightly or manual) that succeeded, with all eight required jobs successful. A push run
// never counts: it tests only what changed since the last green run.
// Any error in the lookup stops the release.
import { pathToFileURL } from 'node:url';
import { JOBS } from './changes.mjs';
import { lastGreen } from './last-green.mjs';

const FULL_RUN_EVENTS = ['schedule', 'workflow_dispatch'];

export async function releaseGreen(env = process.env) {
  const sha = env.GITHUB_SHA;
  if (!/^[0-9a-f]{40}$/.test(sha ?? '')) throw new Error('GITHUB_SHA is not a commit id');
  return (await lastGreen(JOBS, (s) => s === sha, env, `head_sha=${sha}&per_page=100`, FULL_RUN_EVENTS)) === sha;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    if (!(await releaseGreen())) {
      console.log('::error title=CI is not green for this commit::no successful full run (manual or nightly; a push run does not count) of ci.yml on main has all required jobs green for this commit. Run the ci workflow on main (Actions, ci, Run workflow), wait for it to pass, then start the release again.');
      process.exit(1);
    }
    console.log('CI is green for this commit.');
  } catch (e) {
    console.log(`::error title=CI status could not be read::${e.message}`);
    process.exit(1);
  }
}
