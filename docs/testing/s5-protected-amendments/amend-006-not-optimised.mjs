#!/usr/bin/env node
// Amendment for "Not optimised" only when something failed (design section 123; OD-013, STORY-006 AC-10 "fails or times out"; O2-B). CHANGED ASSERTIONS, qa-lead, 24 Dec 2026.
// 1. Core STORY-006: an optimiser answer that is not smaller is not a failure: no label, the cleaned file is still what is stored. The three failure cases are unchanged.
// 2. Web e2e STORY-006 AC5: a scan the engines handle without failing says "Made smaller" or "stays about the same", and never "Not optimised".
// 3. Web e2e STORY-006 AC10: nothing fails on tiny.pdf: a sizes line ("Made smaller" today, by more than a tenth of a few KB), no "Not optimised" line, no label, no chip. The failure cases are pinned in core.
// 4. Android STORY-006: the same as 2.
// Independent of the two STORY-007 amendments (other lines): it applies before or after them.
//
//   node docs/testing/s5-protected-amendments/amend-006-not-optimised.mjs --check
//   node docs/testing/s5-protected-amendments/amend-006-not-optimised.mjs
//   node ... --try     amended copies of the two .ts tests beside them (*.amend-try.*), to run and then delete
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const trial = argv.includes('--try');
const root = resolve(import.meta.dirname, '../../..');

const CORE = 'packages/core/test/STORY-006.single-copy.test.ts';
const WEB = 'e2e/web/STORY-006-optimise.spec.ts';
const YAML = 'e2e/mobile/STORY-006-optimise.yaml';
const edits = [
  [CORE, '//   labels is [\'not_optimised\'] when a PDF was not made smaller (the optimiser failed, timed out, or its output was not smaller than the cleaned file), else []; "handwritten" is never a label (it is is_handwritten).',
    '//   labels is [\'not_optimised\'] when something failed (the optimiser failed, threw or timed out), else [], also when its output was not smaller than the cleaned file; "handwritten" is never a label (it is is_handwritten).'],
  [CORE, `    ['the output is larger than the cleaned file', async () => ({ ok: true, bytes: bytesOf('%PDF-1.7 ' + 'y'.repeat(9000)), pageCount: 5, removedPages: 0 })],
    ['the output is exactly as large as the cleaned file', async () => ({ ok: true, bytes: Uint8Array.from(cleaned), pageCount: 5, removedPages: 0 })],
`, ''],
  [CORE, `  it('STORY-006 AC10 the stored file of a not-optimised PDF still has no active content`, `  it.each([
    ['larger than', async () => ({ ok: true, bytes: bytesOf('%PDF-1.7 ' + 'y'.repeat(9000)), pageCount: 5, removedPages: 0 })],
    ['exactly as large as', async () => ({ ok: true, bytes: Uint8Array.from(cleaned), pageCount: 5, removedPages: 0 })],
  ])('STORY-006 AC10 when the output is %s the cleaned file and nothing failed, the cleaned file is stored with no label', async (_n, optimise) => {
    const b = build({ optimise }); const r = await run(b);
    expect(r).toMatchObject({ ok: true, notOptimised: false, removedPages: 0, pageCount: 5 }); expect(sha(b.put[0]!)).toBe(sha(cleaned));
    expect(b.bodies[0]).toMatchObject({ labels: [], page_count: 5, removed_page_count: 0, size: cleaned.length, sha256: sha(cleaned), source_sha256: sha(dirty) });
    expect((r as { sizes: { before: number; after: number } }).sizes.after).toBe(cleaned.length);
  });
  it('STORY-006 AC10 the stored file of a not-optimised PDF still has no active content`],

  [WEB, `or the neutral "saved as it was" line; never neither, never an error'`, `or "stays about the same"; never "Not optimised" (nothing failed), never an error'`],
  [WEB, "const same = page.getByTestId('upload-not-optimised'); await expect(smaller.or(same)).toBeVisible();",
    "const same = page.getByTestId('upload-same-size'); await expect(smaller.or(same)).toBeVisible();\n    await expect(page.getByTestId('upload-not-optimised')).toHaveCount(0);"],
  [WEB, "} else { await expect(same).toContainText('saved as it was'); await expect(page.getByTestId('upload-made-smaller')).toHaveCount(0); }",
    "} else { await expect(same).toContainText('stays about the same'); await expect(page.getByTestId('upload-made-smaller')).toHaveCount(0); }"],
  [WEB, `  test('STORY-006 AC10 when the file cannot be made smaller it is stored as the cleaned file, with the label not_optimised, the chip "Not optimised" after saving, and no error', async ({ page }) => {`,
    `  test('STORY-006 AC10 a small file the engines handle without failing shows its sizes line: no label, no "Not optimised" line or chip, no error', async ({ page }) => {`],
  [WEB, "const notOptimised = await page.getByTestId('upload-not-optimised').isVisible(); await page.getByTestId('upload-save').click();",
    "await expect(page.getByTestId('upload-made-smaller').or(page.getByTestId('upload-same-size'))).toBeVisible(); await expect(page.getByTestId('upload-not-optimised')).toHaveCount(0); await page.getByTestId('upload-save').click();"],
  [WEB, "    if (notOptimised) { expect(labels).toBe('{not_optimised}'); await expect(page.getByTestId('upload-chip-not-optimised')).toBeVisible(); } else { expect(labels).toBe('{}'); await expect(page.getByTestId('upload-chip-not-optimised')).toHaveCount(0); }\n",
    "    expect(labels).toBe('{}'); await expect(page.getByTestId('upload-chip-not-optimised')).toHaveCount(0); await expect(page.getByTestId('upload-refused')).toHaveCount(0);\n"],

  [YAML, "either how much smaller it is, or that it is saved as it was (the on-device optimise step may not make this file smaller): exactly one of the two", "either how much smaller it is, or that it stays about the same; nothing failed, so never \"Not optimised\""],
  [YAML, `          id: upload-not-optimised
- assertNotVisible:
    id: upload-save-failed`, `          id: upload-same-size
- assertNotVisible:
    id: upload-not-optimised
- assertNotVisible:
    id: upload-save-failed`],
];

const texts = new Map();
let failed = false;
for (const [file, old, next] of edits) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = text.split(old).length - 1;
  texts.set(file, n === 1 ? text.replace(old, () => next) : text);
  if (n !== 1) { process.stderr.write(`${file}: an old text occurs ${n} times, not once: ${JSON.stringify(old.slice(0, 60))}\n`); failed = true; }
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text] of texts) {
  if (trial && file === YAML) continue;
  const out = trial ? file.replace(/\.(test|spec)\.ts$/, '.amend-try.$1.ts') : file;
  if (!check) writeFileSync(resolve(root, out), text);
  process.stdout.write(`${check ? 'ok' : 'written'}: ${out}\n`);
}
if (check) process.stdout.write('nothing was changed\n');
