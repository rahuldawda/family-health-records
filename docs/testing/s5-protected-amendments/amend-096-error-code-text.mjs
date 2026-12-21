#!/usr/bin/env node
// Expected-value amendment to TWO PROTECTED STORY-096 files (qa-lead, 21 Dec 2026), #86 run 50751758441: on Android a nested Text collapses into one native TextView, so an inner Text loses its testID. The team lead's
// decision: testID `error-code` is on the OUTER Text, whose whole text is "Reference code: <code>" (one TalkBack line). The web is not touched.
//   e2e/mobile/STORY-096-error-boundary.yaml: each `error-code` assertion expects exactly "Reference code: render_error" and "Reference code: sync_failed". Every assertNotVisible on the health text and the retry steps stay.
//   apps/mobile/test/STORY-096.error-scale.test.tsx: the code is no longer "alone in its element": the element with testID error-code holds the label and the code, in that order, as one text (React's text-node
//   separators are ignored; the text itself must be exactly "Reference code: sync_failed").
//
//   node docs/testing/s5-protected-amendments/amend-096-error-code-text.mjs --check
//   node docs/testing/s5-protected-amendments/amend-096-error-code-text.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'e2e/mobile/STORY-096-error-boundary.yaml', edits: [
    ['    id: error-code\n    text: "render_error"\n', '    id: error-code\n    text: "Reference code: render_error"\n'],
    ['    id: error-code\n    text: "sync_failed"\n', '    id: error-code\n    text: "Reference code: sync_failed"\n'],
  ] },
  { file: 'apps/mobile/test/STORY-096.error-scale.test.tsx', edits: [
    ['and the code sits alone in its element, with a label.', 'and the code sits in one Text with its label (a nested Text loses its testID on Android).'],
    ["  it('STORY-096 AC4 the code is alone in its element, with a label', () => {\n    const html = render(<ErrorFallback code=\"sync_failed\" onRetry={() => {}} />);\n    expect(html).toMatch(/data-testid=\"error-code\"[^>]*>sync_failed</);\n    expect(html).toContain('Reference code:');\n",
     "  it('STORY-096 AC4 the element with the test id error-code holds the label and the code as one text: \"Reference code: sync_failed\"', () => {\n    const html = render(<ErrorFallback code=\"sync_failed\" onRetry={() => {}} />).replace(/<!-- -->/g, '');\n    expect(html).toMatch(/data-testid=\"error-code\"[^>]*>Reference code: sync_failed</);\n    expect(html.split('data-testid=\"error-code\"').length - 1).toBe(1);\n"],
  ] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 70)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.replace(old, () => neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
