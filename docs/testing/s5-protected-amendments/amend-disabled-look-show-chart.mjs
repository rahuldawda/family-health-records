#!/usr/bin/env node
// Amendment to PROTECTED tests, for the design rulings of 23 Dec 2026 (design-manager, section 11). NOT APPLIED. Changed assertions: the qa-lead approves them, the team lead applies.
// 1. Disabled buttons: opacity 1 with the 1.5 dp pale border, no longer opacity 0.7 (tokens.md 2.2, STORY-103 AC11): STORY-006, STORY-051 (two files).
// 2. Trends list view: the button says "Show chart" and is not a pressed toggle (STORY-026 AC-8): STORY-026 web and Android unit tests and the web e2e spec. The chart view is unchanged.
//   node docs/testing/s5-protected-amendments/amend-disabled-look-show-chart.mjs --check
//   node docs/testing/s5-protected-amendments/amend-disabled-look-show-chart.mjs
//   node docs/testing/s5-protected-amendments/amend-disabled-look-show-chart.mjs --root <dir>   apply to another checkout (a scratch copy)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const at = process.argv.indexOf('--root');
const root = at > 0 ? resolve(process.argv[at + 1]) : resolve(import.meta.dirname, '../../..');
const opacity = (row) => [`expect(Number(${row}.props.style.opacity)).toBe(0.7);`, `expect([Number(${row}.props.style.opacity ?? 1), Number(${row}.props.style.borderWidth)]).toEqual([1, 1.5]);`];
const pressed = [
  "expect(WEB ? t.attrs['aria-pressed'] : t.attrs['aria-selected'] ?? t.attrs['aria-checked'] ?? 'true').toBe('true');\n    expect(text(t)).toMatch(/^Show as (a )?(list|table)$/);",
  "expect(WEB ? t.attrs['aria-pressed'] : t.attrs['aria-selected'] ?? t.attrs['aria-checked']).toBeUndefined();\n    expect(text(t).trim()).toBe('Show chart');",
];
const title = [
  "it('STORY-026 AC-8 the toggle is pressed in the table view and not pressed in the chart view, with one of the two words', () => {",
  "it('STORY-026 AC-8 the toggle says \"Show chart\" with no pressed state in the table view, and is not pressed in the chart view', () => {",
];
const edits = [
  ['apps/mobile/test/STORY-006.upload-screens.test.tsx', opacity('s')],
  ['apps/mobile/test/STORY-051.emergency-card-screen.test.tsx', opacity('r')],
  ['apps/mobile/test/STORY-051.emergency-cold-start.test.tsx', opacity('o')],
  ['apps/web/test/STORY-026.trend-chart.test.tsx', pressed],
  ['apps/web/test/STORY-026.trend-chart.test.tsx', title],
  ['apps/mobile/test/STORY-026.trend-chart.test.tsx', pressed],
  ['apps/mobile/test/STORY-026.trend-chart.test.tsx', title],
  ['e2e/web/STORY-026-trend-chart.spec.ts', ["await expect(toggle).toHaveAttribute('aria-pressed', 'true');", "await expect(toggle).not.toHaveAttribute('aria-pressed');\n  await expect(toggle).toHaveText('Show chart');"]],
];
const next = new Map(); // one text per file, so two edits of the same file both stay
for (const [file, [from, to]] of edits) {
  const text = next.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
  next.set(file, text.replace(from, () => to));
}
if (process.argv.includes('--check')) { process.stdout.write(`ok: the old text is found exactly once in each of ${next.size} files\n`); process.exit(0); }
for (const [file, text] of next) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${next.size} files\n`);
