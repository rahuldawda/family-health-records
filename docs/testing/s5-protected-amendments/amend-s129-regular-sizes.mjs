#!/usr/bin/env node
// Amendment for STORY-129: the Standard look gets the text and button sizes of a regular app (owner, 1 Jan 2027). Left unapplied; the team lead applies it with the code of STORY-129.
// CHANGED ASSERTIONS, so the qa-lead has to agree. Only numbers of the Standard look change, each to the number of docs/design/tokens.md sections 5.2 and 6:
//   body 18 -> 15, small 16 -> 13 (words in a pill 12), label 17 -> 13, title 20 -> 16, title large 22 -> 18, headline 32 -> 22, value 36 -> 22, hero 56 -> 34
//   main buttons and fields 56 -> 48, rows 72 -> 56, chart words 16 -> 12. Every Calm number in these files stays as it is.
// Three places are more than a number:
//   STORY-072 (Android): the sample on the Calm card now shows Calm's real letters, so "nothing is 22 sp" became "no Calm letters outside the Calm card, and some inside it";
//   STORY-103 (Android): the smaller title no longer meets the limit of 16% of the window at 320 and 360 dp, so a window of 240 dp takes the place of the 360 dp one and still proves the limit;
//   css-rules.ts (web helper): its copy of the size tokens gets the new main size and the new row size.
//
//   node docs/testing/s5-protected-amendments/amend-s129-regular-sizes.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s129-regular-sizes.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

// [file, [[old, new, how often the old text is in the file]]]; applied in order
const PLAN = [
  ['apps/mobile/test/STORY-006.upload-screens.test.tsx', [
    ['the two rows are 72 high with their grey lines', 'the two rows are 56 high with their grey lines', 1],
    ['each person is a 72 row with the radio role', 'each person is a 56 row with the radio role', 1],
    ['toBeGreaterThanOrEqual(56)', 'toBeGreaterThanOrEqual(48)', 1],
    ['toBeGreaterThanOrEqual(72)', 'toBeGreaterThanOrEqual(56)', 2],
    ['pinned after the scroll content, 56 high (Calm 64)', 'pinned after the scroll content, 48 high (Calm 64)', 1],
    ['and Delete page, each at least 56', 'and Delete page, each at least 48', 1],
  ]],
  ['apps/mobile/test/STORY-014.review-fields.test.tsx', [
    ['each row is 56 dp or more', 'each row is 48 dp or more', 1],
    ['Save is 56 dp or more', 'Save is 48 dp or more', 1],
    ['toBeGreaterThanOrEqual(56)', 'toBeGreaterThanOrEqual(48)', 3],
  ]],
  ['apps/mobile/test/STORY-014.value-review.test.tsx', [
    ['at least 56 dp high; More at least 48 dp', 'at least 48 dp high; More at least 48 dp', 1],
    ["expect(h('review-yes')).toBeGreaterThanOrEqual(56)", "expect(h('review-yes')).toBeGreaterThanOrEqual(48)", 1],
  ]],
  ['apps/mobile/test/STORY-028.summary-slot.test.tsx', [
    ['type.value (36, weight 700) in Standard', 'type.value (22, weight 700) in Standard', 1],
    ['section 5 (36 sp; Calm 44)', 'section 5 (22 sp; Calm 44)', 1],
    ['expect(typeStd.value.size).toBeGreaterThanOrEqual(36)', 'expect(typeStd.value.size).toBeGreaterThanOrEqual(22)', 1],
    ['"Show all" is at least 56 dp (Calm 64)', '"Show all" is at least 48 dp (Calm 64)', 1],
    ["'summary-out-more'))['min-height'])).toBeGreaterThanOrEqual(56)", "'summary-out-more'))['min-height'])).toBeGreaterThanOrEqual(48)", 1],
  ]],
  ['apps/mobile/test/STORY-050.STORY-102.words-room.test.tsx', [
    ['it.each([[false, 18], [true, 22]])', 'it.each([[false, 15], [true, 22]])', 1],
    ['roomy(words, 22 * 4.5 * 2);', 'roomy(words, 18 * 4.5 * 2);', 1],
  ]],
  ['apps/mobile/test/STORY-051.emergency-card-screen.test.tsx', [
    ['each 72 or more high, a button', 'each 56 or more high, a button', 1],
    ['toBeGreaterThanOrEqual(72)', 'toBeGreaterThanOrEqual(56)', 1],
  ]],
  ['apps/mobile/test/STORY-058.person-sheet.test.tsx', [
    ['every row is at least 72 dp tall', 'every row is at least 56 dp tall', 1],
    ['toBeGreaterThanOrEqual(72)', 'toBeGreaterThanOrEqual(56)', 1],
  ]],
  ['apps/mobile/test/STORY-072.calm-mode-toggle.test.tsx', [
    ['Continue is 56 dp, the cards at least 120 dp, and nothing is 64 dp or 22 sp, even with Calm selected', 'Continue is 48 dp, the cards at least 120 dp, nothing is 64 dp, and only the sample on the Calm card has the Calm letters, even with Calm selected', 1],
    ["['min-height']), 'Continue').toBe(56)", "['min-height']), 'Continue').toBe(48)", 1],
    ["      expect(html).not.toMatch(/font-size:\\s*22px/);\n", "      // the title is 22 sp on a 28 line in Standard; Calm's own letters are 22 sp on another line\n      const calmLetters = (root: string | El) => all(root, (e) => css(e)['font-size'] === '22px' && px(css(e)['line-height']) !== 28).length;\n      const sample = calmLetters(byId(html, 'look-choice-calm')!);\n      expect(sample, 'the Calm card shows its real letters').toBeGreaterThan(0);\n      expect(calmLetters(html), 'Calm letters outside the Calm card').toBe(sample);\n", 1],
  ]],
  ['apps/mobile/test/STORY-090.disclaimer-step.test.tsx', [
    ["it.each([['standard', 56], ['calm', 64]] as const)", "it.each([['standard', 48], ['calm', 64]] as const)", 2],
  ]],
  ['apps/mobile/test/STORY-100.about-you-screen.test.tsx', [
    ['{ bodySize: 18, mainButtonMinHeight: 56, fieldMinHeight: 56 }', '{ bodySize: 15, mainButtonMinHeight: 48, fieldMinHeight: 48 }', 2],
    ['the Standard scale is 18 sp text and 56 dp main buttons and fields (tokens.md section 6, OD-023)', 'the Standard scale is 15 sp text and 48 dp main buttons and fields (tokens.md section 6, STORY-129)', 1],
  ]],
  ['apps/mobile/test/STORY-101.withdraw-consent.test.tsx', [
    ['Standard sizes (OD-023): 56 dp main buttons', 'Standard sizes (STORY-129): 48 dp main buttons', 1],
    ['"Withdraw consent" is a 56 dp button', '"Withdraw consent" is a 48 dp button', 1],
    ['toBeGreaterThanOrEqual(56)', 'toBeGreaterThanOrEqual(48)', 1],
    ['the destructive button is 56 dp (Standard)', 'the destructive button is 48 dp (Standard)', 1],
    ["?? 'NaN')).toBe(56)", "?? 'NaN')).toBe(48)", 1],
  ]],
  ['apps/mobile/test/STORY-103.dev-disabled-look.test.tsx', [
    ['[[320, 2, 51.2, 64], [360, 2, 57.6, 72], [320, 1, 32, 40], [1280, 2, 64, 80]]', '[[240, 2, 38.4, 48], [320, 2, 44, 56], [320, 1, 22, 28], [1280, 2, 44, 56]]', 1],
  ]],
  ['apps/mobile/test/STORY-106.status-pill.test.tsx', [
    ["toEqual([type.bodySmall.size, '700'])", "toEqual([type.caption.size, '700'])", 1],
    ["['standard', 18, type.bodySmall.size, 4, 12]", "['standard', 18, type.caption.size, 4, 12]", 1],
  ]],
  ['apps/mobile/test/STORY-120.person-room.test.tsx', [
    ['[[false, 1, 26], [true, 1, 30], [false, 2, 26], [true, 2, 30]]', '[[false, 1, 22], [true, 1, 30], [false, 2, 22], [true, 2, 30]]', 1],
    ['toEqual([56, 56])', 'toEqual([48, 48])', 1],
  ]],
  ['packages/ui/test/STORY-103.palettes.test.ts', [
    ['expect(t(ui.type).label).toEqual({ size: 17, lineHeight: 24, weight: 500 })', 'expect(t(ui.type).label).toEqual({ size: 13, lineHeight: 18, weight: 500 })', 1],
    ['expect(t(ui.type).title).toEqual({ size: 20, lineHeight: 28, weight: 700 })', 'expect(t(ui.type).title).toEqual({ size: 16, lineHeight: 22, weight: 700 })', 1],
    ['expect(t(ui.type).hero).toEqual({ size: 56, lineHeight: 60, weight: 700 })', 'expect(t(ui.type).hero).toEqual({ size: 34, lineHeight: 40, weight: 700 })', 1],
    ['toEqual([18, 16, 32, 36])', 'toEqual([15, 13, 22, 22])', 1],
    ['toEqual([48, 64, 56])', 'toEqual([48, 64, 48])', 1],
    ['body, headline and value sizes, touch targets and space do not change', 'body, headline and value sizes, touch targets and space', 1],
  ]],
  ['apps/web/test/helpers/css-rules.ts', [
    ["'--size-target-main': '56px'", "'--size-target-main': '48px', '--size-row': '56px'", 1],
  ]],
  ['apps/web/test/STORY-100.about-you-screen.test.tsx', [
    ['use the 56 px classes of the Standard scale', 'use the main size of the Standard scale', 1],
    ['/\\.btn\\s*\\{[^}]*min-height:\\s*56px/s', '/\\.btn\\s*\\{[^}]*min-height:\\s*var\\(--size-target-main\\)/s', 1],
    ['/\\.field\\s*\\{[^}]*min-height:\\s*56px/s', '/\\.field\\s*\\{[^}]*min-height:\\s*var\\(--size-target-main\\)/s', 1],
  ]],
  ['apps/web/test/STORY-103.colour-css.test.ts', [
    ["set.get('--type-body-size')).toBe('1.125rem')", "set.get('--type-body-size')).toBe('0.9375rem')", 1],
  ]],
  ['apps/web/test/STORY-104.controls.test.tsx', [
    ["fields stay 56 px high', () => expect(px(declsOf('.field')['min-height'])).toBe('56px')", "fields are 48 px high', () => expect(px(declsOf('.field')['min-height'])).toBe('48px')", 1],
  ]],
  ['apps/web/test/STORY-106.status-pill.test.tsx', [
    ['radius.full, 16 px weight 700', 'radius.full, 12 px weight 700', 1],
    ["expect(d['font-size']).toBe('var(--type-body-small-size)')", "expect(d['font-size']).toBe('var(--type-caption-size)')", 1],
  ]],
  // the browser tests: read, not run (they need the local stack)
  ['e2e/web/STORY-009-duplicate-file.spec.ts', [
    ['the targets are at least 56 (Skip) and 48 (Save anyway) px', 'the targets are at least 48 (Skip) and 48 (Save anyway) px', 1],
    ['expect(skip.height).toBeGreaterThanOrEqual(56)', 'expect(skip.height).toBeGreaterThanOrEqual(48)', 1],
  ]],
  ['e2e/web/STORY-011-metadata-confirm.spec.ts', [
    ['at least 48 px high (the banner buttons 56)', 'at least 48 px high (the banner buttons too)', 1],
    ["for (const id of ['upload-name-keep', 'upload-name-change', 'upload-save']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(56)", "for (const id of ['upload-name-keep', 'upload-name-change', 'upload-save']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(48)", 1],
  ]],
  ['e2e/web/STORY-014-value-review.spec.ts', [
    ['expect(yes!.height).toBeGreaterThanOrEqual(56)', 'expect(yes!.height).toBeGreaterThanOrEqual(48)', 1],
    ['rows 72, buttons 56 (Calm 64)', 'rows 56 (Calm 72), buttons 48 (Calm 64)', 1],
    ["const big = mode === 'calm' ? 64 : 56;", "const big = mode === 'calm' ? 64 : 48;", 1],
    ["await expectBox(T(page, `review-report-${docOf(w, 'A')}`), 72,", "await expectBox(T(page, `review-report-${docOf(w, 'A')}`), mode === 'calm' ? 72 : 56,", 1],
  ]],
  ['e2e/web/STORY-025-timeline.spec.ts', [
    ["toBeGreaterThanOrEqual(look === 'calm' ? 96 : 72)", "toBeGreaterThanOrEqual(look === 'calm' ? 96 : 56)", 1],
  ]],
  ['e2e/web/STORY-026-trend-chart.spec.ts', [
    ['.filter((s) => s < 16));', '.filter((s) => s < 12));', 1],
    ["expect(small, 'no chart text under 16 px')", "expect(small, 'no chart text under 12 px')", 1],
  ]],
  ['e2e/web/STORY-028-health-summary.spec.ts', [
    ['Show all at least 56 tall, a card at least 48 tall', 'Show all at least 48 tall, a card at least 48 tall', 1],
    ["(await T(page, 'summary-out-more').boundingBox())!.height).toBeGreaterThanOrEqual(56)", "(await T(page, 'summary-out-more').boundingBox())!.height).toBeGreaterThanOrEqual(48)", 1],
    ["(await T(page, 'summary-latest-more').boundingBox())!.height).toBeGreaterThanOrEqual(56)", "(await T(page, 'summary-latest-more').boundingBox())!.height).toBeGreaterThanOrEqual(48)", 1],
  ]],
  ['e2e/web/STORY-057-report-screen.spec.ts', [
    ['Download file 56 (Calm 64)', 'Download file 48 (Calm 64)', 1],
    ["toBeGreaterThanOrEqual(look === 'calm' ? 64 : 56)", "toBeGreaterThanOrEqual(look === 'calm' ? 64 : 48)", 1],
  ]],
  ['e2e/web/STORY-072-calm-mode-setup.spec.ts', [
    ["expect(h, 'Continue is 56 px (Standard), not 64 (Calm)').toBeGreaterThanOrEqual(56)", "expect(h, 'Continue is 48 px (Standard), not 64 (Calm)').toBeGreaterThanOrEqual(48)", 1],
  ]],
  ['e2e/web/STORY-073-card-names.spec.ts', [
    ['Standard: type.title, 20 px (tokens.md 5.2)', 'Standard: type.title, 16 px (tokens.md 5.2)', 1],
    ['toBeCloseTo(20 / 16, 3)', 'toBeCloseTo(16 / 16, 3)', 1],
  ]],
  ['e2e/web/STORY-090-disclaimer-onboarding.spec.ts', [
    ['button heights 56 (Calm 64)', 'button heights 48 (Calm 64)', 1],
    ["toBeGreaterThanOrEqual(look === 'calm' ? 64 : 56)", "toBeGreaterThanOrEqual(look === 'calm' ? 64 : 48)", 1],
  ]],
  ['e2e/web/STORY-100-about-you.spec.ts', [
    ['the fields and the button are at least 56 px high and the body text is 18 px', 'the fields and the button are at least 48 px high and the text in a field is 16 px', 1],
    ['toBeGreaterThanOrEqual(55.5)', 'toBeGreaterThanOrEqual(47.5)', 1],
    ['expect(size).toBeGreaterThanOrEqual(18)', 'expect(size).toBeGreaterThanOrEqual(16)', 1],
  ]],
  ['e2e/web/STORY-107-value-rows.spec.ts', [
    ['parseFloat(getComputedStyle(x).fontSize))))).toBe(56)', 'parseFloat(getComputedStyle(x).fontSize))))).toBe(34)', 1],
  ]],
];

const out = [];
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  // a file is done when the new text of its last line is there and the old one is not
  const [lastOld, lastNew] = subs[subs.length - 1];
  if (!text.includes(lastOld) && text.includes(lastNew)) { out.push([path, null, file]); continue; }
  for (const [a, b, n] of subs) {
    const found = text.split(a).length - 1;
    if (found !== n) { process.stderr.write(`${file}: expected "${a}" ${n} times, found it ${found} times; nothing written\n`); process.exit(1); }
    text = text.split(a).join(b);
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (text === null) process.stdout.write(`already applied ${file}\n`);
  else if (check) process.stdout.write(`would change ${file}\n`);
  else { writeFileSync(path, text); process.stdout.write(`changed ${file}\n`); }
}
