// CI-only trap that proves the Supabase CLI sends no usage data (docs/CI.md, "CLI telemetry"). The CLI (3.8.0) bundles posthog-node; the
// documented switches are DO_NOT_TRACK and SUPABASE_TELEMETRY_DISABLED, but a code path could still ignore them. So `start` maps the PostHog
// hostnames to this machine (/etc/hosts) and listens on port 443 here; any connection attempt is counted. `check` fails if the count is above 0.
// It records connection counts only, never the bytes sent. The job log shows how many attempts and from which local port: nothing else.
//   node scripts/ci/telemetry-trap.mjs listen <count-file>    (internal: run by `start`, as root, because it binds port 443)
import { appendFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';

export const HOSTS = ['eu.i.posthog.com', 'us.i.posthog.com', 'eu.posthog.com', 'us.posthog.com', 'app.posthog.com'];

/** Starts the listeners on 127.0.0.1 and ::1 (the second may not exist) and resolves with the servers once listening. */
export async function listen(countFile, port = 443) {
  writeFileSync(countFile, '');
  const servers = [];
  for (const host of ['127.0.0.1', '::1']) {
    const s = createServer((sock) => { appendFileSync(countFile, 'connection\n'); sock.destroy(); });
    s.on('error', () => {});
    const ok = await new Promise((res) => { s.once('listening', () => res(true)); s.once('error', () => res(false)); s.listen(port, host); });
    if (ok) servers.push(s);
  }
  if (servers.length === 0) throw new Error(`could not listen on port ${port}`);
  return servers;
}

if (process.argv[2] === 'listen' && process.argv[3]) {
  await listen(process.argv[3], Number(process.env.TRAP_PORT ?? 443));
  console.log('telemetry trap listening');
}
