// Checks behind `publish-consent-texts.ts` (STORY-091). Pure functions, node: built-ins only, so a unit test can run them without a database.
// A consent text may be published to `consent_text_versions` on a real database only when ALL of this holds for it:
//   1. CONSENT_VERSIONS (packages/core/src/consent-versions.ts) names it and the file docs/compliance/consent-texts/<version>.md exists;
//   2. the hash in the version is the first 8 hex digits of the SHA-256 of that file's bytes;
//   3. the file follows the format rules (ASCII, LF, no BOM, one final newline);
//   4. no placeholder is left in it ("[OPEN" or "owner to fill in"; README rule 6);
//   5. the English catalogue (packages/i18n/locales/en) equals the file, key by key, so the app shows word for word what is published;
//   6. the file is committed and unchanged since (the words a person agreed to must be in git history).
// --apply also needs a compliance sign-off for each chosen version (missingSignoffs below): the checks above say the file is well formed,
// not that what it promises is true of the app. The compliance-reviewer signs a version off only when it is.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const CONSENT_KINDS = ['privacy_notice', 'family_visibility', 'managed_adult', 'parental', 'disclaimer'] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];
/** What a person needs to join the first family: the privacy notice, the family-visibility consent and the disclaimer. */
export const DEFAULT_KINDS: readonly ConsentKind[] = ['privacy_notice', 'family_visibility', 'disclaimer'];

const VERSION = /^[a-z][a-z0-9_]*-[0-9a-f]{8}$/;
const PLACEHOLDER = /\[OPEN|owner to fill in/i;

export function parseVersions(src: string): Partial<Record<ConsentKind, string>> {
  const out: Partial<Record<ConsentKind, string>> = {};
  for (const kind of CONSENT_KINDS) {
    const m = src.match(new RegExp(`^\\s*${kind}:\\s*'([^']+)'`, 'm'));
    if (m) out[kind] = m[1]!;
  }
  return out;
}

export function parseKinds(arg: string | undefined): ConsentKind[] {
  if (arg === undefined) return [...DEFAULT_KINDS];
  if (arg === 'all') return [...CONSENT_KINDS];
  const kinds = arg.split(',').map((k) => k.trim());
  for (const k of kinds) if (!(CONSENT_KINDS as readonly string[]).includes(k)) throw new Error(`unknown kind: ${k.slice(0, 40)}`);
  if (kinds.length === 0 || new Set(kinds).size !== kinds.length) throw new Error('--kinds needs a list of distinct kinds');
  return kinds as ConsentKind[];
}

export function parseConsentText(text: string): Array<{ key: string; value: string }> {
  const lines = text.split('\n');
  const out: Array<{ key: string; value: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i]!.match(/^## (\S+)$/);
    if (m) out.push({ key: m[1]!, value: lines[i + 1] ?? '' });
  }
  return out;
}

export function flatten(obj: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  else if (typeof obj === 'string') out[prefix] = obj;
  return out;
}

export function loadCatalogue(localesDir: string): Record<string, string> {
  const all: Record<string, string> = {};
  for (const f of readdirSync(localesDir).filter((x) => x.endsWith('.json'))) Object.assign(all, flatten(JSON.parse(readFileSync(join(localesDir, f), 'utf8'))));
  return all;
}

export interface TextCheck { kind: ConsentKind; version: string | null; problems: string[] }

/** Problems with one text file's bytes (steps 2 to 5 above). The messages never quote the text itself. */
export function checkText(version: string, bytes: Buffer, catalogue: Record<string, string>): string[] {
  const problems: string[] = [];
  if (!VERSION.test(version)) return [`version "${version.slice(0, 40)}" is not <label>-<8 hex>`];
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
  if (hash !== version.split('-').pop()) problems.push(`the hash in the version does not match the file (the file hashes to ${hash})`);
  const text = bytes.toString('utf8');
  // eslint-disable-next-line no-control-regex
  if (/[^\u0000-\u007f]/.test(text)) problems.push('the file has a non-ASCII character');
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) problems.push('the file starts with a byte order mark');
  if (text.includes('\r')) problems.push('the file has a carriage return (CRLF line ends)');
  if (!text.endsWith('\n') || text.endsWith('\n\n')) problems.push('the file must end with exactly one newline');
  const placeholders = text.split('\n').filter((l) => PLACEHOLDER.test(l)).length;
  if (placeholders > 0) problems.push(`${placeholders} line(s) still hold a placeholder ("[OPEN" or "owner to fill in"): the owner's details are not filled in`);
  const entries = parseConsentText(text);
  if (entries.length === 0) problems.push('the file has no "## key" entries');
  const differs = entries.filter((e) => catalogue[e.key] !== e.value).map((e) => e.key);
  if (differs.length > 0) problems.push(`the English catalogue differs from the file or lacks ${differs.length} key(s): ${differs.slice(0, 5).join(', ')}${differs.length > 5 ? ', ...' : ''}`);
  return problems;
}

export interface Inputs { root: string; kinds: readonly ConsentKind[]; isDirty: (relativePaths: string[]) => boolean }

/** Run every check for the chosen kinds. Nothing is published unless every chosen kind comes back with no problems. */
export function checkAll({ root, kinds, isDirty }: Inputs): TextCheck[] {
  const versionsRel = 'packages/core/src/consent-versions.ts';
  const versions = parseVersions(readFileSync(join(root, versionsRel), 'utf8'));
  const catalogue = loadCatalogue(join(root, 'packages/i18n/locales/en'));
  return kinds.map((kind) => {
    const version = versions[kind] ?? null;
    if (!version) return { kind, version, problems: [`CONSENT_VERSIONS has no ${kind}`] };
    const rel = `docs/compliance/consent-texts/${version}.md`;
    const file = join(root, rel);
    if (!existsSync(file)) return { kind, version, problems: [`${rel} does not exist`] };
    const problems = checkText(version, readFileSync(file), catalogue);
    if (isDirty([rel, versionsRel])) problems.push('the text file or consent-versions.ts has uncommitted changes: commit them (the words must be in git history)');
    return { kind, version, problems };
  });
}

/** Where the sign-offs live, one line each. The script reads the copy committed in HEAD, so an uncommitted line counts for nothing. */
export const SIGNOFF_FILE = 'docs/compliance/consent-signoffs.txt';

/** The chosen texts that have no line `signed-off <version> compliance-reviewer <yyyy-mm-dd>` in `committed` (null: no such file). */
export function missingSignoffs(checks: readonly TextCheck[], committed: string | null): Array<{ kind: ConsentKind; version: string }> {
  const signed = new Set((committed ?? '').split('\n').map((l) => l.match(/^signed-off (\S+) compliance-reviewer \d{4}-\d{2}-\d{2}\r?$/)?.[1]));
  return checks.flatMap((c) => (c.version && !signed.has(c.version) ? [{ kind: c.kind, version: c.version }] : []));
}

export interface Connection { host: string; port: number; user: string; password: string; database?: string; ssl?: { rejectUnauthorized: true; ca?: string } }

/** Same TLS rule as bootstrap-owner.ts: a database that is not on this machine is reached only over verified TLS. Never echoes the URL. */
export function connectionFrom(env: Record<string, string | undefined>, readCa: (path: string) => string): Connection {
  const raw = env.SUPABASE_DB_URL;
  if (!raw) throw new Error('SUPABASE_DB_URL is not set');
  let target: URL;
  try {
    target = new URL(raw);
    if (target.protocol !== 'postgres:' && target.protocol !== 'postgresql:') throw new Error('scheme');
  } catch {
    throw new Error('SUPABASE_DB_URL is not a postgres URL');
  }
  const host = target.hostname.replace(/^\[|\]$/g, '');
  const isLocal = host === 'localhost' || host === '::1' || /^127\./.test(host);
  const caFile = env.SUPABASE_DB_CA_FILE;
  if (!isLocal && !caFile && target.searchParams.get('sslmode') !== 'verify-full') {
    throw new Error('refusing a non-local database without verified TLS: use sslmode=verify-full in SUPABASE_DB_URL or set SUPABASE_DB_CA_FILE');
  }
  let ssl: Connection['ssl'];
  if (!isLocal) {
    try {
      ssl = caFile ? { rejectUnauthorized: true, ca: readCa(caFile) } : { rejectUnauthorized: true };
    } catch {
      throw new Error('SUPABASE_DB_CA_FILE could not be read');
    }
  }
  return {
    host,
    port: target.port ? Number(target.port) : 5432,
    user: decodeURIComponent(target.username),
    password: decodeURIComponent(target.password),
    database: decodeURIComponent(target.pathname.replace(/^\//, '')) || undefined,
    ssl,
  };
}
