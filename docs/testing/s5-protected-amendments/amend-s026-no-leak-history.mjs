#!/usr/bin/env node
// Amendment for STORY-026 AC-8 (web): checks are added, none is changed or removed (security follow-up of S5-B7).
// The privacy test of Trends now also looks at the browser's history entry, the address and the page title while a result is open, and at test and laboratory names in every address.
//
//   node docs/testing/s5-protected-amendments/amend-s026-no-leak-history.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s026-no-leak-history.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'e2e/web/STORY-026-trend-chart.spec.ts';
const EDITS = [
  [`  await openPreset(page, 'cholesterol');
  await openDetails(page, LDL().find((p) => p.date.startsWith('2019'))!.id);
  await closeDetails(page);
  await T(page, 'trend-list-toggle-1').click(); await expect(T(page, 'trend-table-1')).toBeVisible();
  const reads = dataRequests(traffic);
`, `  await openPreset(page, 'cholesterol');
  const opened = LDL().find((p) => p.date.startsWith('2019'))!.id;
  // the history entry outlives the page (the browser saves it with the tab), so it holds the step only: no person, test, result, laboratory or id
  const kept = () => page.evaluate(() => ({ state: history.state as unknown, all: decodeURIComponent(JSON.stringify([history.state, location.href, document.title])) }));
  const nothingKept = async (when: string) => {
    const k = await kept();
    expect(k.all, when).not.toMatch(/LDL|HDL|CHOL|cholesterol|143\\.08|2\\.71|Sample[ +]Path|Second[ +]Lab|Olive|2019-|Jun 2019/i);
    for (const id of [w.main, w.other, opened]) expect(k.all.includes(id), \`\${when}: no id\`).toBe(false);
    for (const [key, v] of Object.entries((k.state ?? {}) as Record<string, unknown>)) expect(\`\${key} \${typeof v}\`, \`\${when}: only a step, a scroll place, and yes or no\`).toMatch(/^(fhrTrends number|fhrPlace number|fhrSee boolean|fhrValue boolean)$/);
  };
  expect((await kept()).state, 'the chart is a step of its own').not.toBeNull();
  await nothingKept('a chart');
  await openDetails(page, opened); await nothingKept('a result');
  await closeDetails(page);
  await T(page, 'trend-list-toggle-1').click(); await expect(T(page, 'trend-table-1')).toBeVisible(); await nothingKept('the table');
  const reads = dataRequests(traffic);
`],
  [`    expect(u, 'no profile id in any URL of this page').not.toContain(w.main);
  }
  expect(reads.some(`, `    expect(u, 'no profile id in any URL of this page').not.toContain(w.main);
    expect(u, 'no test or laboratory name in any URL').not.toMatch(/cholesterol|triglyceride|Sample[ +]Path|Second[ +]Lab/i);
  }
  expect(reads.some(`],
  [`'no direct table read of lab_values').toEqual([]);
});
`, `'no direct table read of lab_values').toEqual([]);
  // last, because a report's page has reads of its own
  await T(page, \`trend-row-see-\${opened}\`).click();
  await expect(T(page, 'see-on-report').getByTestId('report-page-title')).toBeVisible();
  await nothingKept('the report over the chart');
});
`],
];

let text = readFileSync(resolve(root, FILE), 'utf8');
if (text.includes('const nothingKept = ')) { process.stdout.write('already applied\n'); process.exit(0); }
for (const [from, to] of EDITS) {
  const found = text.split(from).length - 1;
  if (found !== 1) { process.stderr.write(`${FILE}: expected once, found ${found} times: ${from.slice(0, 80)}\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (!check) writeFileSync(resolve(root, FILE), text);
process.stdout.write(`${check ? 'would change' : 'changed'} ${FILE}\n`);
