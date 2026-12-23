// Publishes the approved consent text versions to `public.consent_text_versions` on a real database (STORY-091). Until a version is
// published there, nobody can join (`consent_missing`). Run by the OWNER on their own machine, never from CI:
//
//   SUPABASE_DB_URL=<admin connection> [SUPABASE_DB_CA_FILE=<ca.pem>] node backend/supabase/scripts/publish-consent-texts.ts            # dry run
//   SUPABASE_DB_URL=<admin connection> [SUPABASE_DB_CA_FILE=<ca.pem>] node backend/supabase/scripts/publish-consent-texts.ts --apply    # publish
//
// Options: --apply (without it nothing is written, the default is a dry run), --kinds <list|all> (default: privacy_notice,
// family_visibility,disclaimer; the others are managed_adult and parental).
// Safe by construction: every chosen text is checked first (hash, file format, no placeholder, catalogue equals file, committed;
// see consent-texts-lib.ts) and if any fails, nothing is written. --apply also refuses, writing nothing, unless every chosen
// version has a committed compliance sign-off line (docs/compliance/consent-signoffs.txt) and HEAD is in origin/main; the dry run says which sign-offs are missing. The insert is idempotent (`on conflict do nothing`), runs in one
// transaction, never updates or deletes a row, and a row once published is never changed. Never prints the database URL.
// With no SUPABASE_DB_URL the dry run checks the files only.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { checkAll, connectionFrom, missingSignoffs, parseKinds, SIGNOFF_FILE } from './consent-texts-lib.ts';

const USAGE = 'usage: [SUPABASE_DB_URL=...] node publish-consent-texts.ts [--apply] [--kinds <privacy_notice,family_visibility,...|all>]';
const die = (message: string, code = 1): never => {
  console.error(message);
  process.exit(code);
};

function parseCli(): { apply: boolean; kinds: ReturnType<typeof parseKinds> } {
  try {
    const { values } = parseArgs({ options: { apply: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, kinds: { type: 'string' } }, strict: true, allowPositionals: false });
    if (values.apply && values['dry-run']) throw new Error('--apply and --dry-run together');
    return { apply: values.apply === true, kinds: parseKinds(values.kinds) };
  } catch (e) {
    return die(`${USAGE}${e instanceof Error && /^unknown kind|distinct/.test(e.message) ? `\n${e.message}` : ''}`, 2);
  }
}
const { apply, kinds } = parseCli();

const root = resolve(import.meta.dirname, '../../..');
const isDirty = (paths: string[]): boolean => {
  try {
    return execFileSync('git', ['status', '--porcelain', '--', ...paths], { cwd: root, encoding: 'utf8' }).trim() !== '';
  } catch {
    return true; // cannot tell: treat as not committed
  }
};

const checks = checkAll({ root, kinds, isDirty });
let bad = 0;
for (const c of checks) {
  if (c.problems.length === 0) console.log(`ok       ${c.kind} ${c.version}`);
  else {
    bad += 1;
    console.log(`BLOCKED  ${c.kind} ${c.version ?? '(none)'}`);
    for (const p of c.problems) console.log(`           - ${p}`);
  }
}
if (bad > 0) die(`${bad} text(s) cannot be published. Nothing was written.`);

const committedSignoffs = ((): string | null => {
  try {
    return execFileSync('git', ['show', `HEAD:${SIGNOFF_FILE}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null; // not committed, or cannot tell: no sign-off
  }
})();
const unsigned = missingSignoffs(checks, committedSignoffs);
for (const u of unsigned) console.log(`NO SIGN-OFF  ${u.kind} ${u.version}\n           - ${SIGNOFF_FILE} needs the committed line "signed-off ${u.version} compliance-reviewer <yyyy-mm-dd>"`);
if (apply && unsigned.length > 0) die(`${unsigned.length} text(s) have no committed compliance sign-off. Nothing was written.`);
// A sign-off counts when it went through a pull request: HEAD must be in origin/main. The local ref is enough (main only moves forward), so this needs no network.
const inMain = (): boolean => {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', 'HEAD', 'refs/remotes/origin/main'], { cwd: root, stdio: 'ignore' });
    return true;
  } catch {
    return false; // not an ancestor, no such ref, or cannot tell
  }
};
if (apply && !inMain()) die('HEAD is not in origin/main: run "git fetch origin", check out main and try again. Nothing was written.');

if (!process.env.SUPABASE_DB_URL) {
  if (apply) die('SUPABASE_DB_URL is not set', 2);
  console.log('dry run: files are ready; the database was not checked (SUPABASE_DB_URL is not set).');
  process.exit(0);
}

const config = (() => {
  try {
    return connectionFrom(process.env, (p) => readFileSync(p, 'utf8'));
  } catch (e) {
    return die(e instanceof Error ? e.message : 'bad connection settings', 2);
  }
})();
const { default: pg } = await import('pg');
const client = new pg.Client(config);
try {
  await client.connect();
  await client.query(apply ? 'begin' : 'begin read only');
  for (const c of checks) {
    const existing = await client.query<{ text_version: string }>('select text_version from public.consent_text_versions where kind = $1 order by published_at, text_version', [c.kind]);
    const have = existing.rows.map((r) => r.text_version);
    if (have.includes(c.version!)) {
      const current = have.at(-1) === c.version;
      if (!current) process.exitCode = 1;
      console.log(current ? `already published  ${c.kind} ${c.version}` : `NOT CURRENT        ${c.kind} ${c.version} was published before and has been replaced by ${have.at(-1)}; publishing it again does not bring it back`);
      continue;
    }
    if (have.length > 0) console.log(`note     ${c.kind}: ${have.length} other version(s) are already published; this one becomes the latest`);
    if (!apply) {
      console.log(`would publish      ${c.kind} ${c.version}`);
      continue;
    }
    const res = await client.query('insert into public.consent_text_versions (kind, text_version) values ($1, $2) on conflict do nothing', [c.kind, c.version]);
    console.log(res.rowCount === 1 ? `published          ${c.kind} ${c.version}` : `already published  ${c.kind} ${c.version}`);
  }
  await client.query(apply ? 'commit' : 'rollback');
  if (!apply) console.log('dry run: nothing was written. Add --apply to publish.');
} catch (e) {
  await client.query('rollback').catch(() => undefined);
  const code = typeof (e as { code?: unknown }).code === 'string' && /^[A-Z0-9_]{3,20}$/.test((e as { code: string }).code) ? ` (${(e as { code: string }).code})` : '';
  die(`could not publish${code}. Nothing was written.`);
} finally {
  await client.end().catch(() => undefined);
}
