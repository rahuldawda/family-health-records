#!/usr/bin/env node
// Amendment to ONE PROTECTED assertion (qa-lead, 22 Dec 2026, team lead ruling), S5-B8: apps/web/test/STORY-028.summary-slot.test.tsx, "the card has the accessible name of the contract", required
// the aria-label to EQUAL the shared sentence `cardLabel(card)`. A card is now a link, and axe's `label-content-name-mismatch` (WCAG 2.5.3 Label in Name: a voice-control user says what they see) fails
// when the name does not contain the visible text: the visible copy says "mg/dL" while the sentence says "milligrams per decilitre". The team lead keeps the axe rule and changes this test instead:
//   the name must START with the card's visible text (the text of `.summary-card__inner`, in order; case, punctuation and spacing ignored, as axe compares); extra context may follow.
// The other two checks of the test stay: the name still contains "milligrams per decilitre", and still ends with ", unverified, source deleted" when both apply. cardLabel itself and its protected core
// tests (STORY-028.summary-text) are unchanged. The Android test (accessibilityLabel equals cardLabel) is unchanged: the rule is a web accessibility check and TalkBack reads the sentence.
//   node docs/testing/s5-protected-amendments/amend-s5b8-card-label-in-name.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s5b8-card-label-in-name.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '../../../apps/web/test/STORY-028.summary-slot.test.tsx');
const OLD = "    expect(card.attrs['aria-label']).toBe(cardLabel(cardsOf(FULL)[0]!));\n    expect(card.attrs['aria-label']).toContain('milligrams per decilitre');";
const NEW = [
  "    // WCAG 2.5.3 Label in Name (axe label-content-name-mismatch): the name STARTS with the visible text of the card; extra context (units in words, unverified, source deleted) may follow.",
  "    const norm = (s: string) => s.toLowerCase().replace(/[^\\p{L}\\p{N}]+/gu, ' ').trim();",
  "    const inner = all(card, (e) => (e.attrs.class ?? '').split(' ').includes('summary-card__inner'))[0];",
  "    expect(inner, 'the card keeps its visible copy').toBeDefined();",
  "    const visible = norm(text(inner!));",
  "    expect(visible.length).toBeGreaterThan(10);",
  "    const name = card.attrs['aria-label'] ?? '';",
  "    expect(norm(name).startsWith(visible), `the name \"${name}\" must start with the visible text \"${visible}\"`).toBe(true);",
  "    expect(card.attrs['aria-label']).toContain('milligrams per decilitre');",
].join('\n');
const IMP_OLD = "import { cardLabel, changeSentence, rangeLine, type SummaryCard, type SummaryView } from '@fhr/core';";
const IMP_NEW = "import { changeSentence, rangeLine, type SummaryCard, type SummaryView } from '@fhr/core'; // cardLabel is no longer compared with equality here";
const text = readFileSync(file, 'utf8');
const n = Math.max(text.split(OLD).length - 1, text.split(IMP_OLD).length - 1) === 1 && text.split(OLD).length === 2 && text.split(IMP_OLD).length === 2 ? 1 : 0;
if (n !== 1) { process.stderr.write(`an old text is not found exactly once (already amended?). Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(file, text.replace(OLD, () => NEW).replace(IMP_OLD, () => IMP_NEW));
process.stdout.write('amended apps/web/test/STORY-028.summary-slot.test.tsx\n');
