#!/usr/bin/env node
// Amendment (ci; two safety guards from the security review, no assertion changes; docs/CI.md, "Local databases only"):
// SR4: resetSql refuses, in the same transaction and before anything is removed, a database that holds an account that is not a test account.
//      This covers a tunnel or a port forward on 127.0.0.1, which the address check cannot see.
// SR5: the web e2e export world checks the upload address it is given before it sends a file to it.
// Also switches on the matching check in scripts/ci/local-only.test.mjs.
//
//   node docs/testing/s5-protected-amendments/amend-release-safety-sr.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-release-safety-sr.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

// Every seeder, fixture and stand-in identity uses @example.test. The message holds no address.
const ACCOUNT_CHECK = `  do $$ begin if exists (select 1 from auth.users where email is null or lower(email) not like '%@example.test') then
    raise exception 'reset refused: this database holds accounts that are not test accounts'; end if; end $$;
`;

/** [file, old text (once), new text] */
const EDITS = [
  ['e2e/support/seed.ts', 'export const resetSql = () => `\n', `export const resetSql = () => \`\n${ACCOUNT_CHECK}`],
  ['e2e/web/support/export-world.ts', "import { fn, idToken, signIn } from '../../support/flow.ts';\n", "import { fn, idToken, signIn } from '../../support/flow.ts';\nimport { assertLocalHttp } from '../../support/local-only.ts';\n"],
  ['e2e/web/support/export-world.ts', "  const put = await fetch(c.url, { method: 'PUT',", "  assertLocalHttp(c.url, 'the upload address');\n  const put = await fetch(c.url, { method: 'PUT',"],
  ['scripts/ci/local-only.test.mjs', 'const RESET_CHECKS_ACCOUNTS = false;\n', 'const RESET_CHECKS_ACCOUNTS = true;\n'],
];

const texts = new Map();
let changed = 0;
for (const [file, before, after] of EDITS) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  texts.set(file, text);
  if (text.includes(after)) continue;
  const found = text.split(before).length - 1;
  if (found !== 1) {
    process.stderr.write(`${file}: expected the old text once, found it ${found} times\n`);
    process.exit(1);
  }
  texts.set(file, text.replace(before, () => after));
  changed++;
}
if (changed === 0) process.stdout.write('already applied\n');
else if (check) process.stdout.write(`would make ${changed} change(s) in ${texts.size} file(s)\n`);
else {
  for (const [file, text] of texts) writeFileSync(resolve(root, file), text);
  process.stdout.write(`made ${changed} change(s)\n`);
}
