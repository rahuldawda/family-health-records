// Independent watchdog: a Cloudflare Worker on a daily cron (ADR-005 item 3, OD-002).
// It pings Supabase (a second keep-alive), asks ops-status which jobs are late, opens one GitHub issue per late
// job and re-enables a scheduled workflow that GitHub disabled for inactivity.
// It holds no database credential: ops-status answers only "on_time" or "late". STORY-097 AC7.
export interface WatchdogEnv {
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
  WATCHDOG_SECRET: string;
  GITHUB_WATCHDOG_TOKEN: string;
  /** "owner/repo" */
  GITHUB_REPO: string;
}

type Fetch = typeof globalThis.fetch;
const JOBS = ['keep-alive', 'backup', 'restore-test', 'usage', 'purge'];

export async function runWatchdog(env: WatchdogEnv, fetch: Fetch): Promise<{ late: string[] }> {
  const base = env.SUPABASE_URL.replace(/\/+$/, '');
  try {
    const ping = await fetch(`${base}/rest/v1/rpc/ping`, {
      method: 'POST',
      headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, 'content-type': 'application/json' },
      body: '{}',
    });
    void ping.body?.cancel();
  } catch {
    // a failed ping shows up as a failed ops-status call next; do not stop here
  }

  const res = await fetch(`${base}/functions/v1/ops-status`, { method: 'GET', headers: { 'x-watchdog-secret': env.WATCHDOG_SECRET } });
  if (res.status !== 200) throw new Error(`ops-status answered ${res.status}`);
  const status = (await res.json()) as Record<string, string>;
  const late = JOBS.filter((job) => status[job] === 'late');
  if (late.length === 0) return { late };

  const gh = (path: string, init: RequestInit = {}) =>
    fetch(`https://api.github.com/repos/${env.GITHUB_REPO}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${env.GITHUB_WATCHDOG_TOKEN}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'fhr-watchdog',
        'content-type': 'application/json',
      },
    });

  const open = await gh('/issues?state=open&labels=watchdog');
  if (!open.ok) throw new Error(`github issues list answered ${open.status}`);
  const titles = new Set(((await open.json()) as { title: string }[]).map((i) => i.title));

  for (const job of late) {
    const title = `Late job: ${job}`;
    if (!titles.has(title)) {
      const created = await gh('/issues', {
        method: 'POST',
        body: JSON.stringify({
          title,
          labels: ['watchdog'],
          body: `The scheduled job ${job} has not recorded a heartbeat in time. Check the ${job}.yml workflow runs and, if GitHub disabled the workflow, the watchdog has tried to enable it again.\n`,
        }),
      });
      if (!created.ok) throw new Error(`github issue create answered ${created.status}`);
    }
    const wf = await gh(`/actions/workflows/${job}.yml`);
    if (wf.ok && ((await wf.json()) as { state?: string }).state === 'disabled_inactivity') {
      const enabled = await gh(`/actions/workflows/${job}.yml/enable`, { method: 'PUT' });
      if (!enabled.ok) throw new Error(`github workflow enable answered ${enabled.status}`);
    }
  }
  return { late };
}

interface ScheduledController { cron: string; scheduledTime: number }
interface ExecutionContext { waitUntil(p: Promise<unknown>): void }

export default {
  scheduled(_event: ScheduledController, env: WatchdogEnv, ctx: ExecutionContext): void {
    ctx.waitUntil(runWatchdog(env, (input, init) => fetch(input, init)));
  },
};
