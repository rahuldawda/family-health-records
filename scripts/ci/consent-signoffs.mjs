// Compliance sign-off gates outside the publish script (STORY-091, security review of PR #119). The line format and its parser are the publish script's own.
//   node scripts/ci/consent-signoffs.mjs check [root]     fails when a migration writes a consent text version with no sign-off line (L1)
//   node scripts/ci/consent-signoffs.mjs summary [root]   says which shipped versions are not signed off, in the job summary; never fails (web preview)
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { missingSignoffs, parseVersions, SIGNOFF_FILE } from '../../backend/supabase/scripts/consent-texts-lib.ts';

/** Published by a migration before the rule. No sign-off is invented for it: the compliance-reviewer decides. Never add to this list to make a check pass. */
export const KNOWN_UNSIGNED = { '20261222045000_slice5_disclaimer_ack.sql': ['disclaimer-ca2e694a'] };

const VERSION_LITERAL = /'([a-z][a-z0-9_]*-[0-9a-f]{8})'/;
const TABLE = String.raw`(?:"?public"?\s*\.\s*)?"?consent_text_versions"?`;

/** SQL without comments. A `--` inside a string (an odd number of quotes before it on the line) is kept. */
function withoutComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').split('\n').map((line) => {
    for (let i = line.indexOf('--'); i >= 0; i = line.indexOf('--', i + 2)) if ((line.slice(0, i).split("'").length - 1) % 2 === 0) return line.slice(0, i);
    return line;
  }).join('\n');
}

/** The top-level `(...)` rows after VALUES, or null when what follows is not a plain list of rows. */
function rows(text) {
  const head = /^\s*(?:\([^()]*\)\s*)?values\s*/i.exec(text);
  if (!head) return null;
  const out = [];
  let i = head[0].length;
  while (text[i] === '(') {
    let depth = 0;
    let quoted = false;
    const start = i;
    for (; i < text.length; i++) {
      if (text[i] === "'") quoted = !quoted;
      else if (!quoted && text[i] === '(') depth++;
      else if (!quoted && text[i] === ')' && --depth === 0) break;
    }
    if (depth !== 0) return null;
    out.push(text.slice(start + 1, i));
    const next = /^\s*,\s*/.exec(text.slice(i + 1));
    if (!next) break;
    i += 1 + next[0].length;
  }
  return out.length ? out : null;
}

/** Every write to the table in one migration: the versions it names, or `null` for a write whose version cannot be read from the text. */
export function writtenVersions(sql) {
  const clean = withoutComments(sql);
  const out = [];
  for (const m of clean.matchAll(new RegExp(String.raw`\b(insert\s+into|merge\s+into|update(?:\s+only)?|copy)\s+${TABLE}(?![\w])`, 'gi'))) {
    const list = /^insert/i.test(m[1]) ? rows(clean.slice(m.index + m[0].length)) : null;
    if (!list) out.push(null);
    // The version is the second value of a row: a literal and nothing else, so an expression or a parameter cannot pass.
    else for (const row of list) out.push(new RegExp(String.raw`^\s*'[^']*'\s*,\s*${VERSION_LITERAL.source}\s*(?:,|$)`).exec(row)?.[1] ?? null);
  }
  return out;
}

/** @param {{name: string, sql: string}[]} migrations @param {string} signoffs the sign-off file's text */
export function migrationProblems(migrations, signoffs) {
  return migrations.flatMap(({ name, sql }) => writtenVersions(sql).flatMap((version) => {
    if (version === null) return [`${name}: writes consent_text_versions in a way whose version cannot be read; insert literal rows ('kind', '<label>-<8 hex>')`];
    if ((KNOWN_UNSIGNED[name] ?? []).includes(version) || missingSignoffs([{ kind: 'privacy_notice', version, problems: [] }], signoffs).length === 0) return [];
    return [`${name}: ${version} has no sign-off line in ${SIGNOFF_FILE}`];
  }));
}

const readOr = (path, fallback) => { try { return readFileSync(path, 'utf8'); } catch { return fallback; } };

function main([command, rootArg]) {
  const root = resolve(rootArg ?? join(import.meta.dirname, '../..'));
  const signoffs = readOr(join(root, SIGNOFF_FILE), '');
  if (command === 'check') {
    const dir = join(root, 'backend/supabase/migrations');
    const found = migrationProblems(readdirSync(dir).filter((f) => f.endsWith('.sql')).map((name) => ({ name, sql: readFileSync(join(dir, name), 'utf8') })), signoffs);
    for (const p of found) console.log(`::error title=Consent text without a compliance sign-off::${p}`);
    if (found.length === 0) console.log('every consent text version that a migration writes is signed off or listed as known');
    process.exit(found.length ? 1 : 0);
  }
  if (command === 'summary') {
    const shipped = Object.entries(parseVersions(readFileSync(join(root, 'packages/core/src/consent-versions.ts'), 'utf8'))).map(([kind, version]) => ({ kind, version, problems: [] }));
    const unsigned = missingSignoffs(shipped, signoffs);
    const text = unsigned.length
      ? `### Consent texts not signed off\n\nThis preview shows texts that are not signed off by compliance (${SIGNOFF_FILE}). Do not share its link with family.\n\n${unsigned.map((u) => `- ${u.kind} ${u.version}`).join('\n')}\n`
      : '### Consent texts\n\nEvery shipped version is signed off.\n';
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
    return;
  }
  console.error('usage: consent-signoffs.mjs check|summary [root]');
  process.exit(2);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));
