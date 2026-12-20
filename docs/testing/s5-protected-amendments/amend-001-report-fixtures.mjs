#!/usr/bin/env node
// Amendment to a PROTECTED e2e spec (STORY-001 AC9, S5-A3), prepared by web-qa for the team lead's fast path. A fix of the test data and its scoping, not a weaker assertion.
// The report-fixtures test listed every folder of fixtures/reports as `report.pdf`. The image-only fixtures (fx19 png, fx20 and fx27 jpeg) have no such file, so setInputFiles died with ENOENT.
// Now: only folders that have a report.pdf are picked, and the test asserts the set cannot shrink silently: every fx folder holds exactly one `report.*` file, the picked count equals
// (all fx folders minus the image-only ones), and it is still at least 30. The checks that every one of them reaches the check screen with no CSP violation are unchanged.
//
//   node docs/testing/s5-protected-amendments/amend-001-report-fixtures.mjs --check   # verify the old text is found exactly once; writes nothing
//   node docs/testing/s5-protected-amendments/amend-001-report-fixtures.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-001-upload-file.spec.ts';
const edits = [
  {
    old: `    const reports = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(root, d.name, 'report.pdf'));
    expect(reports.length, 'the synthetic report fixtures').toBeGreaterThanOrEqual(30);`,
    new: `    const folders = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && d.name.startsWith('fx')).map((d) => d.name);
    // every fixture folder holds exactly one report.* file; the image-only ones (png, jpeg) are not PDFs and are picked by the photo tests, not here
    const kind = (name: string) => { const r = readdirSync(join(root, name)).filter((f) => /^report\\.[a-z]+$/.test(f)); expect(r.length, \`\${name} holds exactly one report.* file\`).toBe(1); return r[0]!; };
    const kinds = folders.map((n) => ({ n, f: kind(n) }));
    const imageOnly = kinds.filter((k) => k.f !== 'report.pdf');
    const reports = kinds.filter((k) => k.f === 'report.pdf').map((k) => join(root, k.n, 'report.pdf'));
    expect(reports.length, 'every non-image fixture is picked: the set cannot shrink silently').toBe(folders.length - imageOnly.length);
    expect(reports.length, 'the synthetic report fixtures').toBeGreaterThanOrEqual(30);`,
  },
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(e.old, () => e.new);
}
if (check) { process.stdout.write('ok: the old text is found exactly once (1 file)\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
