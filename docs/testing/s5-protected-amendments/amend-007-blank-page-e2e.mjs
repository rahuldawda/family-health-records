#!/usr/bin/env node
// Amendment to the PROTECTED spec e2e/web/STORY-006-optimise.spec.ts, AC9 and R4/R5 (qa-lead, 24 Dec 2026, on feat/story-007-page-removal; apply with amend-007-blank-pages-only.mjs).
// Why: only provably blank pages are removed now. Page 2 of hostileE1() holds words, so it is rightly kept, and these two tests can no longer drop a page with it. CHANGED TEST DATA and stronger assertions:
// page 2 becomes a provably blank page that carries the canary in a PDF comment (same byte length, so the file stays valid), so "nothing of a removed page is stored or sent" is still proven on a page that
// really goes; AC9 now also asserts that exactly one page was removed and two are stored. No assertion is removed.
//
//   node docs/testing/s5-protected-amendments/amend-007-blank-page-e2e.mjs --check
//   node docs/testing/s5-protected-amendments/amend-007-blank-page-e2e.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'e2e/web/STORY-006-optimise.spec.ts';

const helper = `/** hostileE1 with page 2 made provably blank: the canary stays in its content as a comment. Same length, so the offsets of the file hold. */
function blankPageE1(): Buffer {
  const s = Buffer.from(hostileE1()).toString('latin1'); const words = \`BT /F1 12 Tf 72 700 Td (\${CANARY_REMOVED_PAGE}) Tj ET\`;
  expect(s.split(words), 'the page to drop is found once').toHaveLength(2);
  return Buffer.from(s.replace(words, \`%\${CANARY_REMOVED_PAGE}\`.padEnd(words.length)), 'latin1');
}
`;
// [old, new, times]
const edits = [
  ['let fam: Family;\n', `${helper}let fam: Family;\n`, 1],
  ["const w = await watchUpload(page); const picked = Buffer.from(hostileE1()); const file = tempFile('hostile-e1.pdf', picked);", "const w = await watchUpload(page); const picked = blankPageE1(); const file = tempFile('hostile-e1.pdf', picked);", 1],
  ["    expect(row).toEqual([sha(body), sha(picked), String(body.length), 'ready']);\n",
    "    expect(row).toEqual([sha(body), sha(picked), String(body.length), 'ready']);\n    expect((await db().rows(`select page_count, removed_page_count from public.documents where profile_id = '${fam.owner.profileId}'`))[0], 'the blank page really went').toEqual(['2', '1']);\n", 1],
  ["expect(await startUpload(page, tempFile('hostile-e1.pdf', Buffer.from(hostileE1())), fam.owner.profileId)).toBe('review');", "expect(await startUpload(page, tempFile('hostile-e1.pdf', blankPageE1()), fam.owner.profileId)).toBe('review');", 1],
  ['const fileHashes = [sha(Buffer.from(hostileE1())), sha(storedBody)];', 'const fileHashes = [sha(blankPageE1()), sha(storedBody)];', 1],
];

let text = readFileSync(resolve(root, file), 'utf8');
let failed = false;
for (const [old, next, times] of edits) {
  const n = text.split(old).length - 1;
  if (n !== times) { process.stderr.write(`${file}: an old text occurs ${n} times, not ${times}: ${JSON.stringify(old.slice(0, 60))}\n`); failed = true; continue; }
  text = text.split(old).join(next);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) {
  process.stdout.write(`ok: ${file} can be amended (nothing was changed)\n`);
} else {
  writeFileSync(resolve(root, file), text);
  process.stdout.write(`amended: ${file}\n`);
}
