#!/usr/bin/env node
// Amendment to ONE PROTECTED Playwright spec (qa-lead, 22 Dec 2026), team lead decision TR-2 order B: on both platforms the chart comes right after the summary; the legend and the buttons come after it.
// An expected-value change: the Tab order of `e2e/web/STORY-026-trend-chart.spec.ts` (keyboard test) was legend, toggle, add, earlier, later, scroll, point; it is now scroll (only at 360), point, legend, toggle, add,
// with Earlier and Later after the chart and before the end of the controls (the position among them is left free). The one-Tab-stop-in-the-chart and scroll-region assertions are unchanged.
// Needs amend-b7-tab-order-stop.mjs applied first (the walk's stop condition changes from that script's text). The walk now ends when a category comes round again (Tab wrapped) or at the footer.
// The helper that reaches the chart started from the first legend button and tabbed forward; the chart is now before it, so it tabs forward from the title.
// No Maestro flow and no unit test pins the old order (they use ids, not order); checked by search.
//   node docs/testing/s5-protected-amendments/amend-b7-tab-order-chart-first.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-tab-order-chart-first.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-026-trend-chart.spec.ts';
const edits = [
  ["    if (order.at(-1) !== c) order.push(c);\n    if (c === 'footer' || (order.includes('point') && c !== 'point')) break;\n",
   "    if (order.at(-1) === c) continue;\n    if (c === 'footer' || order.includes(c)) break; // the walk wrapped round, or reached the footer\n    order.push(c);\n"],
  ["  const expected = ['legend', 'toggle', 'add', 'earlier', 'later', 'scroll', 'point'];\n  const seen = expected.filter((c) => order.includes(c));\n  expect(order.filter((c) => expected.includes(c)), 'the contract order').toEqual(seen);\n",
   "  // TR-2 order B (team lead, 22 Dec 2026): the chart right after the summary, then the legend and the buttons\n  const expected = ['scroll', 'point', 'legend', 'toggle', 'add'];\n  const seen = expected.filter((c) => order.includes(c));\n  expect(order.filter((c) => expected.includes(c)), 'the contract order').toEqual(seen);\n  expect(seen, 'the chart, the legend, the toggle and Add a test are all Tab stops').toEqual(order.includes('scroll') ? expected : expected.slice(1));\n  for (const c of ['earlier', 'later']) if (order.includes(c)) expect(order.indexOf(c), `${c} comes after the chart`).toBeGreaterThan(order.indexOf('point'));\n"],
  ["await T(page, 'trend-legend-1').locator('button').first().focus(); for (let i = 0; i < 12 &&", "await T(page, 'trend-title').focus(); for (let i = 0; i < 12 &&"],
];
const path = resolve(root, file);
const src = readFileSync(path, 'utf8');
const problems = edits.filter(([o]) => src.split(o).length - 1 !== 1).map(([o]) => `${file}: expected the old text once: ${o.slice(0, 70)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, edits.reduce((t, [o, n]) => t.replace(o, () => n), src));
process.stdout.write(`amended ${file}\n`);
