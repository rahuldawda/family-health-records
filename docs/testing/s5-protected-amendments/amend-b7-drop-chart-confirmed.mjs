#!/usr/bin/env node
// Amendment to ONE PROTECTED core test (qa-lead, 22 Dec 2026), team lead decision: the key `chart.confirmed` is dropped (a confirmed point needs no word of its own in the legend: the circle and "In range"
// and the other status words say it). packages/core/test/STORY-026.trend-series.test.ts required EVERY legend entry to have a word key; now the unverified and source-deleted entries must, and the
// confirmed entry must have none (absent or null). Its kind and shape assertions are unchanged, so the legend still has an entry for each kind present.
//   node docs/testing/s5-protected-amendments/amend-b7-drop-chart-confirmed.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-drop-chart-confirmed.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/STORY-026.trend-series.test.ts';
const OLD = "    for (const l of both) expect(l.wordKey).toBeTruthy();\n";
const NEW = "    for (const l of both.filter((x) => x.kind !== 'confirmed')) expect(l.wordKey, l.kind).toBeTruthy();\n    expect(both.find((l) => l.kind === 'confirmed')!.wordKey ?? null, 'a confirmed point has no word key of its own (chart.confirmed is dropped)').toBeNull();\n";
const path = resolve(root, file);
const src = readFileSync(path, 'utf8');
const n = src.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, src.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
