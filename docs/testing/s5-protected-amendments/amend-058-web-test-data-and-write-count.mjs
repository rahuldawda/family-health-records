#!/usr/bin/env node
// Amendment to two PROTECTED files (e2e/web/STORY-058-whose-reports.spec.ts and e2e/web/support/person.ts), qa-lead, 21 Dec 2026, for the team lead to apply (fast path). Both are test-data and scoping changes;
// no assertion is removed or weakened. From web-qa's run of the spec at 929dd7e (Chromium, 17 of 20):
//  1. The caregiver-sheet case expects the caregiver to see the withdrawn adult Yara. The server shows a withdrawn adult only to the owner and to the person who created them (STORY-058 cell 14), and the fixture
//     had the owner create Yara. The data is fixed: the caregiver creates Yara (the owner still sees her, as the owner sees every withdrawn profile). The assertion stays.
//  2. "Picking the selected row writes nothing" counted every non-GET request, including the read-only POST of the sheet to the function list-withdrawn-profiles. A new helper `watchRealWrites` (in person.ts)
//     counts PATCH, PUT and DELETE, and every POST except the known read functions (list-withdrawn-profiles); the set_my_* RPCs are POSTs, so they count. The three "writes nothing" checks of the spec use it.
//     The assertions stay: a pick of the selected row, a click on a row that cannot be chosen, and keyboard moves and Escape still write nothing.
//
//   node docs/testing/s5-protected-amendments/amend-058-web-test-data-and-write-count.mjs --check
//   node docs/testing/s5-protected-amendments/amend-058-web-test-data-and-write-count.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const spec = 'e2e/web/STORY-058-whose-reports.spec.ts';
const person = 'e2e/web/support/person.ts';

const HELPER = `
/** Known read-only POST endpoints: opening the sheet may call them, and they write nothing. */
export const READ_ONLY_POSTS = ['/functions/v1/list-withdrawn-profiles'];
/**
 * Counts real writes to the Supabase origin: every PATCH, PUT and DELETE, and every POST except the known read functions (the set_my_* RPCs are POSTs, so they count).
 * Unlike \`watchWrites\` of family.ts it does not count the sheet's own read-only POST.
 */
export function watchRealWrites(page: Page): { count: () => number; urls: () => string[] } {
  const seen: string[] = [];
  const api = new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin;
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.origin !== api || u.pathname.startsWith('/auth/v1/token')) return;
    const m = r.method();
    if (['GET', 'HEAD', 'OPTIONS'].includes(m)) return;
    if (m === 'POST' && READ_ONLY_POSTS.includes(u.pathname)) return;
    seen.push(\`\${m} \${u.pathname}\`);
  });
  return { count: () => seen.length, urls: () => [...seen] };
}
`;

const edits = [
  { file: spec, old: "  Y = await addManagedAdult(db(), fam, { name: NAMES.Y, dob: OLD_DOB, relationship: 'grandparent' });\n", new: "  Y = await addManagedAdult(db(), fam, { name: NAMES.Y, dob: OLD_DOB, relationship: 'grandparent', by: 'caregiver' });\n", times: 1 },
  { file: spec, old: "rows, withdrawManaged } from './support/person.ts';", new: "rows, watchRealWrites, withdrawManaged } from './support/person.ts';", times: 1 },
  { file: spec, old: 'const w = watchWrites(page);', new: 'const w = watchRealWrites(page);', times: 3 },
  { file: spec, old: 'VIEWPORTS, watchWrites, failWrites,', new: 'VIEWPORTS, failWrites,', times: 1 },
  { file: person, old: 'export const profileIdOf = ', new: `${HELPER.trimStart()}export const profileIdOf = `, times: 1 },
];

const texts = new Map([spec, person].map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
let bad = false;
for (const e of edits) {
  const n = texts.get(e.file).split(e.old).length - 1;
  if (n !== e.times) { process.stderr.write(`${e.file}: "${e.old.slice(0, 50).trim()}" occurs ${n} times, expected ${e.times}.\n`); bad = true; }
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found the expected number of times\n'); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).split(e.old).join(e.new));
for (const [f, t] of texts) { writeFileSync(resolve(root, f), t); process.stdout.write(`amended ${f}\n`); }
