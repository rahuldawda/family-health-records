// After a production web deploy (deploy-web.yml): the live /.well-known/assetlinks.json must be the file that was built. Android wants it served
// as application/json, over HTTPS, with no redirect (https://developer.android.com/training/app-links/configure-assetlinks, read 25 Dec 2026).
// Cloudflare Pages answers a file it does not have with the app's index.html and 200 (no 404.html: the single-page fallback), so status alone proves nothing.
// With the link off (--off) it checks the reverse: no earlier assetlinks.json is still served. Not found, or the app page, is fine.
// Usage: node ops/check-assetlinks.ts <built assetlinks.json | --off> <https origin>. No dependencies, no secrets; everything it reads is public.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

type Fetch = (url: string, init: { redirect: 'manual'; cache: 'no-store'; signal: AbortSignal }) => Promise<Response>;
/** `expected` null: the link is off and nothing of ours may be served. */
export interface Check { origin: string; expected: string | null; fetchImpl?: Fetch; tries?: number; waitMs?: number }

const get = (url: string, fetchImpl: Fetch) => fetchImpl(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15_000) });

async function stillServed(url: string, fetchImpl: Fetch): Promise<string | null> {
  const res = await get(url, fetchImpl);
  if (res.status === 404) return null;
  if (res.status !== 200) return `it answers ${res.status}, so it cannot be told whether an old file is still there`;
  try { JSON.parse(await res.text()); } catch { return null; } // the single-page fallback: the app's page
  return 'an earlier file is still served although the App Link is off';
}

async function problemWith(url: string, expected: unknown, fetchImpl: Fetch): Promise<string | null> {
  const res = await get(url, fetchImpl);
  if (res.status !== 200) return `it answers ${res.status}${res.status >= 300 && res.status < 400 ? ' (a redirect; Android follows none)' : ''}`;
  const type = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (type !== 'application/json') return `its content type is "${type}", not application/json (text/html means the file is missing and the app page was served)`;
  let live: unknown;
  try { live = JSON.parse(await res.text()); } catch { return 'it is not JSON'; }
  return isDeepStrictEqual(live, expected) ? null : 'it is not the file that was just built (package id or fingerprint differ)';
}

/** Null when the live file is right; otherwise what is wrong, after the last try (a new deploy can take a moment to be served). */
export async function checkAssetlinks({ origin, expected, fetchImpl = fetch, tries = 6, waitMs = 10_000 }: Check): Promise<string | null> {
  const base = new URL(origin);
  if (base.protocol !== 'https:') return 'the web origin is not https';
  const url = new URL('/.well-known/assetlinks.json', base).href;
  const wanted: unknown = expected === null ? null : JSON.parse(expected);
  let problem: string | null = null;
  for (let attempt = 1; attempt <= tries; attempt++) {
    problem = await (expected === null ? stillServed(url, fetchImpl) : problemWith(url, wanted, fetchImpl)).catch((e: Error) => `it could not be fetched (${e.name})`);
    if (problem === null) return null;
    if (attempt < tries) await new Promise((done) => setTimeout(done, waitMs));
  }
  return problem;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [file, origin] = process.argv.slice(2);
  if (!file || !origin) throw new Error('usage: check-assetlinks.ts <built assetlinks.json | --off> <https origin>');
  const off = file === '--off';
  const problem = await checkAssetlinks({ origin, expected: off ? null : readFileSync(file, 'utf8') });
  if (problem) {
    console.log(`::error title=App Link file::${origin}/.well-known/assetlinks.json: ${problem}`);
    process.exit(1);
  }
  console.log(off ? 'No assetlinks.json is live, as expected with the App Link off.' : 'The live assetlinks.json matches the build.');
}
