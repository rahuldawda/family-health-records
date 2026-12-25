// The test harness empties account and family tables. It writes only to a database, API or storage on this computer (docs/CI.md, "Local databases only").
// Allowed hosts: loopback (localhost, 127.0.0.0/8, ::1) and an address this computer has on a Docker bridge interface (the "gateway" that
// test-local.sh and CI give the stand-ins). There is no switch to turn this off. The messages never hold the connection string.
//   node e2e/support/local-only.ts [database-url ...]     checks the URLs given, else SUPABASE_DB_URL, SUPABASE_URL and LOCAL_DB_URL if set
import { isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import { pathToFileURL } from 'node:url';

export type Interfaces = Record<string, { address: string }[] | undefined>;
export interface Machine {
  env?: Record<string, string | undefined>;
  interfaces?: () => Interfaces;
}

export const RULE = 'the test harness writes only to this computer (loopback or the local Docker bridge)';

/** docker0 and the br-<id> bridges Docker makes for its networks. */
const DOCKER_BRIDGE = /^(docker0|br-[0-9a-f]{12})$/;

function isLocalHost(host: string, interfaces: () => Interfaces): boolean {
  const h = host.toLowerCase().replace(/^\[(.*)\]$/, '$1');
  if (h === 'localhost' || h === '::1') return true;
  if (!isIPv4(h)) return false;
  if (h.startsWith('127.')) return true;
  return Object.entries(interfaces()).some(([name, addresses]) => DOCKER_BRIDGE.test(name) && (addresses ?? []).some((a) => a.address === h));
}

// Stricter than a URL parser on purpose: libpq splits a connection URI its own way ('?' or '#' before '@' moves the host), takes a list of
// hosts, and lets query parameters (host, hostaddr, service) replace the host. Anything that is not exactly one plain host is refused.
const DB_URI = /^postgres(?:ql)?:\/\/(?:[^@/?#,\s]*@)?(\[[0-9A-Fa-f:.]+\]|[A-Za-z0-9.-]+)(?::\d{1,5})?(?:\/[A-Za-z0-9_-]*)?(?:\?([^#\s]*))?$/;
const DB_PARAMETER = /^(sslmode|connect_timeout|application_name)=[A-Za-z0-9_.-]*$/;

/** Throws unless `url` is a postgres URL of a database on this computer. `name` is what the message calls it. */
export function assertLocalDatabase(url: string | undefined, name = 'SUPABASE_DB_URL', { env = process.env, interfaces = networkInterfaces }: Machine = {}): void {
  const refuse = (why: string): never => {
    throw new Error(`${name} refused: ${why}; ${RULE}`);
  };
  if (!url) refuse('it is not set');
  const match = DB_URI.exec(url as string) ?? refuse('it is not a plain postgres URL with one host');
  if (match[2] !== undefined && !match[2].split('&').every((p) => DB_PARAMETER.test(p))) refuse('it has a query parameter that is not allowed');
  // libpq would connect to these instead of, or besides, the host in the URL.
  if (env.PGHOSTADDR || env.PGSERVICE) refuse('PGHOSTADDR or PGSERVICE is set');
  if (!isLocalHost(match[1] as string, interfaces)) refuse('its host is not on this computer');
}

/** The same rule for an HTTP address (Auth, functions, signed storage links). */
export function assertLocalHttp(url: string | undefined, name = 'SUPABASE_URL', { interfaces = networkInterfaces }: Machine = {}): void {
  let target: URL | undefined;
  try {
    target = new URL(url ?? '');
  } catch {
    // the message below
  }
  if (!target || !/^https?:$/.test(target.protocol) || !isLocalHost(target.hostname, interfaces)) {
    throw new Error(`${name} refused: it is not an http address on this computer; ${RULE}`);
  }
}

/** For a harness entry point: whatever it was given must be local. A name that is not set means the local default.
 *  An empty value is given, and is refused: libpq and pg would then take the host from PGHOST. */
export function assertLocalEnv(env: Record<string, string | undefined> = process.env, machine: Machine = {}): void {
  const m = { ...machine, env };
  for (const name of ['SUPABASE_DB_URL', 'LOCAL_DB_URL']) if (env[name] !== undefined) assertLocalDatabase(env[name], name, m);
  // VITE_SUPABASE_URL: the web build that the specs drive writes to it.
  for (const name of ['SUPABASE_URL', 'VITE_SUPABASE_URL']) if (env[name] !== undefined) assertLocalHttp(env[name], name, m);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const given = process.argv.slice(2);
    if (given.length === 0) assertLocalEnv();
    else given.forEach((url, i) => assertLocalDatabase(url, `database URL ${i + 1}`));
  } catch (e) {
    process.stderr.write(`${(e as Error).message}\n`);
    process.exit(1);
  }
}
