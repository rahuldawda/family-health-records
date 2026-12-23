#!/usr/bin/env node
// Amendment to ONE PROTECTED golden test (STORY-006 AC8, strip-active-content; feat/s5-a12-save-values, docproc, 23 Dec 2026): speed only. Two tests each walked every report fixture inside
// one `it` (111 fixtures on this branch, 35 on main) and passed the 5 s limit under load. Each is now one test per fixture, with the same assertions. No longer time limit, nothing skipped,
// nothing loosened; "the fixtures include droppable pages (at least 3)" becomes a test of its own.
//
//   node docs/testing/s5-protected-amendments/amend-a12-strip-per-fixture.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-strip-per-fixture.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/golden/STORY-006.optimise-strip-active-content.test.ts';

const edits = [
  { old: `  it('STORY-006 AC8 the output of every accepted file has the same pages and the same text as its input, and none of the active names or dropped keys', async () => {
    const bad: string[] = [];
    for (const f of fixtures()) {
      const r = await all(f); if (!r.ok) continue;
      const a = await view(bytesOf(f)); const b = await view(r.bytes);
`,
    new: `  it.each(fixtures().map((f) => [f.id, f] as const))('STORY-006 AC8 %s: the output of an accepted file has the same pages and the same text as its input, and none of the active names or dropped keys', async (_id, f) => {
      const bad: string[] = [];
      const r = await all(f); if (!r.ok) return;
      const a = await view(bytesOf(f)); const b = await view(r.bytes);
` },
  { old: `      for (const k of ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate']) if (String(b.info[k] ?? '') !== '') bad.push(\`\${f.id}: Info \${k} kept\`);
    }
    expect(bad).toEqual([]);
`,
    new: `      for (const k of ['Title', 'Author', 'Subject', 'Keywords', 'Creator', 'Producer', 'CreationDate', 'ModDate']) if (String(b.info[k] ?? '') !== '') bad.push(\`\${f.id}: Info \${k} kept\`);
    expect(bad).toEqual([]);
` },
  { old: `  it('STORY-007 for every fixture with a droppable page: the kept pages have their text, and a line of each dropped page is nowhere in the output (raw and inflated)', async () => {
    const bad: string[] = []; let withDrops = 0;
    for (const f of fixtures()) {
      const drop = f.pages.filter((p) => !p.must_keep).map((p) => p.page); const keep = f.pages.filter((p) => p.must_keep).map((p) => p.page);
      if (drop.length === 0 || keep.length === 0) continue;
      withDrops++;
      const src`,
    new: `  const droppable = () => fixtures().filter((f) => f.pages.some((p) => !p.must_keep) && f.pages.some((p) => p.must_keep));
  it('STORY-007 the fixtures include droppable pages', () => { expect(droppable().length, 'the fixtures include droppable pages').toBeGreaterThanOrEqual(3); });
  it.each(droppable().map((f) => [f.id, f] as const))('STORY-007 %s: the kept pages have their text, and a line of each dropped page is nowhere in the output (raw and inflated)', async (_id, f) => {
      const bad: string[] = [];
      const drop = f.pages.filter((p) => !p.must_keep).map((p) => p.page); const keep = f.pages.filter((p) => p.must_keep).map((p) => p.page);
      const src` },
  { old: `      if (!r.ok) { if (r.reason !== 'verification_failed') bad.push(\`\${f.id}: \${r.reason}\`); continue; }`,
    new: `      if (!r.ok) { expect(r.reason).toBe('verification_failed'); return; }` },
  { old: `        if (own.length && stringsIn(r.bytes, own).length) bad.push(\`\${f.id}: text of dropped page \${p} survives\`);
      }
    }
    expect(withDrops, 'the fixtures include droppable pages').toBeGreaterThanOrEqual(3);
    expect(bad).toEqual([]);
`,
    new: `        if (own.length && stringsIn(r.bytes, own).length) bad.push(\`\${f.id}: text of dropped page \${p} survives\`);
      }
    expect(bad).toEqual([]);
` },
];

let text = readFileSync(resolve(root, file), 'utf8');
let bad = false;
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once: ${e.old.slice(0, 70)}\n`); bad = true; }
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once (${edits.length} edits, 1 file)\n`); process.exit(0); }
for (const e of edits) text = text.replace(e.old, () => e.new);
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
