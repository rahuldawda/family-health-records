#!/usr/bin/env node
// Amendment to THREE PROTECTED core tests (feat/auto-accept-floors, docproc, 22 Dec 2026), for the security review of PR #120 (two Medium findings):
//   1. extractValues / parseDocument no longer assume a text layer when no source is named: no source (or an unknown one) reads as the strictest, 'ocr', which is never auto-accepted. A caller
//      that read a born-digital PDF says so with `{ source: 'digital' }`. The tests below read digital fixtures and rows and name that source now (the product has no caller yet).
//   2. `hold` of RoutingInput is required (route.ts), so a caller cannot skip the dictionary gate: the routing test's base input says `hold: null`.
// Each edit adds the missing argument and changes nothing else.
//
//   node docs/testing/s5-protected-amendments/amend-o1-source-and-hold-required.mjs --check
//   node docs/testing/s5-protected-amendments/amend-o1-source-and-hold-required.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const ROUTING = 'packages/core/test/STORY-013.routing.test.ts';
const SHAPE = 'packages/core/test/STORY-012.value-shape.test.ts';
const CALIB = 'packages/core/test/golden/STORY-012.confidence-calibration.test.ts';
const edits = [
  { file: ROUTING,
    old: "const base: RoutingInput = { origin: 'parser', source: 'digital', confidence: 0.9, marker_code: 'TG', unit_recognised: true };",
    new: "const base: RoutingInput = { origin: 'parser', source: 'digital', confidence: 0.9, marker_code: 'TG', unit_recognised: true, hold: null };" },
  { file: ROUTING,
    old: "extractValues([pageOf([cells('WBC', value, unit)])], { thresholds: cfg });",
    new: "extractValues([pageOf([cells('WBC', value, unit)])], { thresholds: cfg, source: 'digital' });" },
  { file: SHAPE,
    old: "  const values = extractValues([page]);",
    new: "  const values = extractValues([page], { source: 'digital' });" },
  { file: SHAPE,
    old: "    expect(extractValues([page])).toEqual(values);",
    new: "    expect(extractValues([page], { source: 'digital' })).toEqual(values);" },
  { file: CALIB,
    old: "const runs = () => goldenRuns((pages) => extractValues(pages));",
    new: "const runs = () => goldenRuns((pages) => extractValues(pages, { source: 'digital' }));" },
];

const files = [...new Set(edits.map((e) => e.file))];
const texts = new Map(files.map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
let bad = false;
for (const e of edits) {
  const n = texts.get(e.file).split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: the old text occurs ${n} times, not once: ${e.old.slice(0, 70)}\n`); bad = true; }
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once (${edits.length} edits, ${files.length} files)\n`); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).replace(e.old, () => e.new));
for (const f of files) { writeFileSync(resolve(root, f), texts.get(f)); process.stdout.write(`amended ${f}\n`); }
