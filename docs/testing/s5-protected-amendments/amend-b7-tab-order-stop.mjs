#!/usr/bin/env node
// Amendment to ONE PROTECTED Playwright spec (react-developer, 22 Dec 2026, for the qa-lead and the team lead to approve; nothing is weakened).
//  e2e/web/STORY-026-trend-chart.spec.ts, the keyboard test, walks Tab from the title and stops "at the footer" (`disclaimer-footer`). The footer is plain text (S5-B1, not a Tab stop), so the walk never
//  stops there: after the last control of the page Tab wraps to the start, the same seven stops are collected three times, and the comparison `toEqual(seen)` fails on the repeats, not on the order.
//  The fix stops the walk as soon as a Tab leaves the chart after its one stop (`point`), which is what "from the title to the footer" means for the controls; the order, the one stop and the scroll region
//  are asserted exactly as before.
//   node docs/testing/s5-protected-amendments/amend-b7-tab-order-stop.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-tab-order-stop.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-026-trend-chart.spec.ts';
const OLD = "    if (c === 'footer') break;\n";
const NEW = "    if (c === 'footer' || (order.includes('point') && c !== 'point')) break;\n";
const path = resolve(root, file);
const src = readFileSync(path, 'utf8');
const n = src.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, src.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
