#!/usr/bin/env node
// Amendment to ONE PROTECTED golden (docproc, 22 Dec 2026), S5-A8: the S5-A7 Android text path golden (apps/mobile/test/STORY-012.STORY-001.android-text-path.test.ts) reads the PDFium character dump of the
// digital report fixtures, which predates fx37 (plain letter) and fx38 (three dates). The characters of the two new fixtures are in the NEW file apps/mobile/test/data/pdfium-chars-fx37-fx38.json.gz (same format;
// made with the PDFium engine through pypdfium2, boxes rounded to 0.01 pt; the same method reproduced all 21220 characters of the existing 31 fixtures with no difference). This script makes the golden read both
// files, so it covers all 33 digital fixtures (values and the page-removal plan). The existing dump file is not touched. After applying, add the new data file to the protected list.
//
//   node docs/testing/s5-protected-amendments/amend-a8-android-dump-fx37-fx38.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-android-dump-fx37-fx38.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/mobile/test/STORY-012.STORY-001.android-text-path.test.ts';
const data = 'apps/mobile/test/data/pdfium-chars-fx37-fx38.json.gz';
const edits = [
  ["const dump = JSON.parse(gunzipSync(readFileSync(join(import.meta.dirname, 'data/pdfium-chars-reports.json.gz'))).toString('utf8')) as Dump;\n",
   "const readDump = (name: string) => JSON.parse(gunzipSync(readFileSync(join(import.meta.dirname, 'data', name))).toString('utf8')) as Dump;\nconst dump: Dump = { ...readDump('pdfium-chars-reports.json.gz'), ...readDump('pdfium-chars-fx37-fx38.json.gz') }; // S5-A8: fx37 and fx38 are in their own file\n"],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => `${file}: expected the old text exactly once: ${old.slice(0, 70)}`);
if (!existsSync(resolve(root, data))) problems.push(`${data} is missing`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once and the new dump file exists\n'); process.exit(0); }
writeFileSync(resolve(root, file), edits.reduce((t, [old, neu]) => t.replace(old, () => neu), text));
process.stdout.write(`amended ${file}\n`);
