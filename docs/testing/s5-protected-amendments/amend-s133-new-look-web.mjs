#!/usr/bin/env node
// Amendment for STORY-133: the web app in the new look (owner, 1 Jan 2027; docs/design/look/components.md; docs/stories/STORY-133.md). Left unapplied; the team lead applies it with the code of STORY-133, AFTER
// amend-121-sidebar, amend-s129-regular-sizes, amend-s130-range-bar and amend-s132-new-look. It takes the place of amend-128-laptop-sizes, which is then not applied.
// CHANGED ASSERTIONS, so the qa-lead has to agree. What changes, and where it is checked now:
//   1. Four colours (Green, Wine, Blue, Graphite) in place of Cool and Warm. Each of the eight sets is still compared with the palette, value by value.
//   2. The app has its own two font files, served from our own origin; Calm keeps the font of the device.
//   3. The emergency card: the blood group is drawn and said in words, the contact stands on the card before the conditions and medicines, the date of the last change is the last line.
//   4. The bar of a phone is Home, Reports, Add, Trends, Family; the chosen one is darker and heavier, without a pill. Settings and Activity stand behind the name on Home.
//
//   node docs/testing/s5-protected-amendments/amend-s133-new-look-web.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s133-new-look-web.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

/** From `start` up to (not including) `end`, each there once, is replaced by `text`. */
const block = (start, end, text) => ({ start, end, text });

// [file, [[old, new, how often the old text is in the file] or block(...)]]; applied in order
const PLAN = [
  ['apps/web/test/STORY-102.appearance-boot.test.ts', [
    ["it.each(['cool', 'warm'].flatMap(", "it.each(['green', 'wine', 'blue', 'graphite'].flatMap(", 1],
    ["    'STORY-102 AC2 AC12 %s: the defaults, and no error', (_n, stored) => {\n      const r = boot(stored);\n      expect(r.attrs).toEqual({ 'data-palette': 'cool' });", "    'STORY-102 AC2 AC12 %s: the defaults, and no error', (_n, stored) => {\n      const r = boot(stored);\n      expect(r.attrs).toEqual({ 'data-palette': 'green' });", 1],
    ["['unknown values', '{\"palette\":\"pink\",\"mode\":\"dim\"}'],", "['unknown values', '{\"palette\":\"pink\",\"mode\":\"dim\"}'], ['a colour of before, cool', '{\"palette\":\"cool\",\"mode\":\"system\"}'], ['a colour of before, warm', '{\"palette\":\"warm\",\"mode\":\"system\"}'],", 1],
  ]],
  ['apps/web/test/STORY-102.appearance-screen.test.tsx', [
    ['STORY-102 AC4 AC19 Calm or Standard, then Colours, then Mode, then the note, Save last', 'STORY-102 AC4 AC19 Calm or Standard, then the colour, then light or dark, then the note, Save last', 1],
    ["toEqual(['Size and layout', 'Colours', 'Mode'])", "toEqual(['Size and layout', 'Colour', 'Light or dark'])", 2],
    ["'palette=cool', 'palette=warm',", "'palette=green', 'palette=wine', 'palette=blue', 'palette=graphite',", 1],
    ['STORY-102 AC1 defaults are Cool and Same as device', 'STORY-102 AC1 defaults are Green and Same as device', 1],
    ["toEqual(['standard', 'cool', 'system'])", "toEqual(['standard', 'green', 'system'])", 1],
    ["['appearance-selected-cool', 'Selected', 'true']", "['appearance-selected-green', 'Selected', 'true']", 1],
    ["expect(previews.map((e) => [e.tag, e.attrs['data-preview'], e.attrs['aria-hidden'], e.attrs['focusable'], text(e)])).toEqual([['svg', 'cool', 'true', 'false', ''], ['svg', 'warm', 'true', 'false', '']]);", "expect(previews.map((e) => [e.attrs['data-preview'], e.attrs['aria-hidden'], text(e)])).toEqual(['green', 'wine', 'blue', 'graphite'].map((p) => [p, 'true', ''])); // a small card (STORY-133)", 1],
    ['gains "Cool, same as device"', 'gains "Green, same as device"', 1],
    [".toBe('Cool, same as device')", ".toBe('Green, same as device')", 1],
  ]],
  ['apps/web/test/STORY-103.colour-css.test.ts', [
    block('// [block of appearance.md section 9, media, selectors, palette, mode]', 'const norm = ', `// The greys and the status colours are the same in every theme, so they stand once for a mode; a theme holds only the card and the filled button (STORY-132). [media, where the mode is chosen, mode]
const NAMES = ['green', 'wine', 'blue', 'graphite'];
const PLACES: [string, string, string][] = [['', '', 'light'], [DARK, '', 'dark'], ['', '[data-mode="light"]', 'light'], ['', '[data-mode="dark"]', 'dark']];
/** The rules that give one set its colours, the later one winning: the mode's own, then the theme's. Green is the one without a choice, so it is in the mode's own rule. */
const BLOCKS: [string, string, string, string, string[][]][] = PLACES.flatMap(([media, chosen, m]) => NAMES.map((p): [string, string, string, string, string[][]] => [
  \`\${media || 'any device'} \${chosen}\`, media, p, m,
  [[\`:root\${chosen}\`], ...(p === 'green' ? [] : [[\`:root[data-palette="\${p}"]\${chosen}\`, \`\${chosen ? \`:root\${chosen} \` : ''}[data-preview="\${p}"]\`]])],
]));
`),
    block("  it.each(BLOCKS)('STORY-103 AC5 block", "  it('STORY-103 AC10 print", `  it.each(BLOCKS)('STORY-103 AC5 %s: every colour of the set and the color-scheme', (_n, media, p, m, parts) => {
    const all = rules();
    const found = parts.map((selectors) => all[find(all, media, selectors)]);
    expect(found.every((r) => r !== undefined), \`\${media} \${JSON.stringify(parts)}\`).toBe(true);
    const decls = Object.assign({}, ...found.map((r) => r!.decls)) as Record<string, string>;
    const got = Object.fromEntries(Object.entries(decls).filter(([k]) => k.startsWith('--color-')).map(([k, v]) => [k, v.toUpperCase()]));
    const want = Object.fromEntries(Object.entries(palette(p, m)).filter(([k]) => k !== 'scrim').map(([k, v]) => [\`--color-\${kebab(k)}\`, v.toUpperCase()]));
    delete got['--color-scrim'];
    expect(got).toEqual(want);
    expect(decls['color-scheme']).toBe(m);
  });
  it.each(PLACES)('STORY-103 AC7 %s %s: the small card of each colour has its own colours in any theme', (media, chosen, m) => {
    const all = rules();
    for (const p of NAMES) {
      const rule = all.find((r) => r.media.replace(/\\s*:\\s*/, ': ') === media && r.selectors.map(norm).includes(\`\${chosen ? \`:root\${chosen} \` : ''}[data-preview="\${p}"]\`));
      expect(rule?.decls['--color-card'], p).toBe(palette(p, m)['card']);
    }
  });
  it('STORY-103 AC5 the blocks are in the order that lets a chosen mode beat the device', () => {
    const all = rules();
    const at = PLACES.map(([media, chosen]) => [[\`:root\${chosen}\`], ...NAMES.slice(1).map((p) => [\`:root[data-palette="\${p}"]\${chosen}\`])].map((selectors) => find(all, media, selectors))).flat();
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
`),
  ]],
  ['apps/web/test/STORY-103.font.test.ts', [
    ["// STORY-103 AC8: the system font,", "// STORY-103 AC8: two font files of our own (STORY-132), the font of the device in Calm,", 1],
    ["  it('STORY-103 AC8 html uses the system stack', () => expect(tidy(declsOf('html')['font-family'] ?? '')).toBe(STACK));\n", "  it('STORY-103 AC8 html uses our text font, with the font of the device after it and alone in Calm', () => {\n    expect(tidy(declsOf('html')['font-family'] ?? '')).toBe('var(--font-text,var(--font-device))');\n    const device = [...appRules().filter((r) => r.decls['--font-device']).map((r) => tidy(r.decls['--font-device']!))];\n    expect(device).toEqual([STACK]);\n    expect(appRules().filter((r) => r.decls['--font-text'] === 'var(--font-device) !important').flatMap((r) => r.selectors)).toEqual([\"html[data-ui-mode='calm']\"]);\n  });\n  it('STORY-132 AC4 the font files come from our own origin: every face names a file beside the stylesheet', () => {\n    const css = readFileSync(join(import.meta.dirname, '../src/styles.css'), 'utf8');\n    const from = [...css.matchAll(/@font-face \\{[^}]*url\\('([^']+)'\\)/g)].map((m) => m[1]!);\n    expect(from).toHaveLength(2);\n    for (const f of from) expect(f).toMatch(/^\\.\\/fonts\\/[\\w-]+\\.woff2$/);\n  });\n", 1],
    ["import { describe, expect, it } from 'vitest';\n", "import { readFileSync } from 'node:fs';\nimport { join } from 'node:path';\nimport { describe, expect, it } from 'vitest';\n", 1],
  ]],
  ['apps/web/test/STORY-106.tab-indicator.test.tsx', [
    ['the selected tab is marked by a pill behind its icon and by weight, not by colour alone.', 'the selected tab is marked by its weight and a heavier icon, not by colour alone (STORY-133).', 1],
    ["const TABS = ['nav-home', 'nav-reports', 'nav-trends', 'nav-more'];", "const TABS = ['nav-home', 'nav-reports', 'nav-trends', 'nav-family', 'add-report'];", 1],
    ["toEqual(['', '', 'page', '']);", "toEqual(['', '', 'page', '', '']);", 1],
    block("  it('STORY-106 AC7 AC8 selected:", '});\n', `  it('STORY-106 AC7 AC8 STORY-133 AC27 selected: full ink, weight 500 and a heavier icon, no pill; the others second ink', () => {
    const on = declsOf("html[data-phone] .appnav-item[aria-current='page']");
    expect([on['color'], on['font-weight']]).toEqual(['var(--color-ink)', '500']);
    expect(declsOf("html[data-phone] .appnav-item[aria-current='page'] .appnav-icon")['background']).toBe('none');
    expect(Number(declsOf("html[data-phone] .appnav-item[aria-current='page'] .look-icon")['stroke-width'])).toBeGreaterThan(1.5);
    expect(declsOf('html[data-phone] .appnav-item')['color']).toBe('var(--color-ink2)');
    expect(declsOf('.appnav-item')['font-weight']).toBe('400');
  `),
    ["import { declsOf, px } from", "import { declsOf } from", 1],
  ]],
  ['apps/web/test/STORY-051.emergency-card-web.test.tsx', [
    ['STORY-051 AC4 name as the heading, "Last updated <date>", then blood group, allergies, conditions, medicines, contact, in that DOM order, then the disclaimer', 'STORY-051 AC4 STORY-133 AC9 name as the heading, then blood group, allergies, contact, conditions, medicines and "Updated <date>", in that DOM order, then the disclaimer', 1],
    ["const order = ['ec-title', 'ec-last-updated', 'ec-blood-group', 'ec-allergies', 'ec-conditions', 'ec-medicines', 'ec-contact', 'ec-call'].map(at);", "const order = ['ec-title', 'ec-blood-group', 'ec-allergies', 'ec-contact', 'ec-contact-phone', 'ec-conditions', 'ec-medicines', 'ec-last-updated', 'disclaimer-footer'].map(at);", 1],
    ["expect(tag(html, 'ec-title')).toMatch(/^<h1\\b/); expect(text(html, 'ec-last-updated')).toBe(fmt(cat.emergency.lastUpdated!, { date: '19 Dec 2026' }));\n    expect(at('ec-call')).toBeLessThan(at('disclaimer-footer'));", "expect(tag(html, 'ec-title')).toMatch(/^<h2\\b/); expect(text(html, 'ec-page-title')).toBe(cat.emergency.whoseTitle); expect(text(html, 'ec-last-updated')).toBe('Updated 19 Dec 2026');\n    expect(text(html, 'ec-blood-group')).toBe('O positive'); // said in words; the drawn sign is for the eye\n    // on a laptop the number itself is the way to call, on a phone a button that stays at the end of the window\n    const wide = view({ laptop: true }); expect(tag(wide, 'ec-call')).toMatch(/^<a\\b/); expect(wide.indexOf('data-testid=\"ec-call\"')).toBeLessThan(wide.indexOf('data-testid=\"ec-conditions\"')); expect(tag(html, 'ec-call')).toMatch(/^<a\\b/);", 1],
  ]],
  ['apps/web/test/STORY-051.emergency-design-fixes.test.tsx', [
    ["STORY-051 the contact sub-labels are h3 under the h2 contact heading, and a line says what to do if the computer cannot call", "STORY-051 STORY-133 AC9 the parts of the card are h3 under the name, what stands beside it is h2, and the number is there to read and copy where the computer cannot call", 1],
    ["const html = view(); expect(html).toMatch(/<h3[^>]*>Emergency contact name<\\/h3>/); expect(html).toMatch(/<h3[^>]*>Phone number<\\/h3>/); expect(html).not.toMatch(/<h2[^>]*>Phone number/);\n    expect(html).toContain('data-testid=\"ec-no-call\"');", "const html = view({ laptop: true }); expect(html).toMatch(/<h2[^>]*data-testid=\"ec-title\"[^>]*>Ravi Synthetic<\\/h2>/);\n    expect([...html.matchAll(/<h3[^>]*>([^<]*)<\\/h3>/g)].map((m) => m[1])).toEqual(['Blood group', 'Allergies', 'Emergency contact']);\n    expect([...html.matchAll(/<h2[^>]*>([^<]*)<\\/h2>/g)].map((m) => m[1])).toEqual(['Ravi Synthetic', 'Conditions', 'Medicines']);\n    expect(html).toMatch(/data-testid=\"ec-contact-phone\"[^>]*>(?:<a[^>]*>)?\\+91 98765 43210</);", 1],
  ]],

  // ------------------------------------------------------------------------------------------------------------ browser tests: the helper of Trends, then file by file
  ['e2e/web/support/trends.ts', [
    ["  await expect(page.getByTestId(`trend-chart-${n}`)).toBeVisible();\n", "  await toPoints(page); // STORY-133: one test in Standard is its newest result, a chart and the list of its results\n  await expect(page.getByTestId(`trend-chart-${n}`)).toBeVisible();\n", 1],
    ["import type { Db } from '../../support/seed.ts';\n", "import type { Db } from '../../support/seed.ts';\nimport { toPoints } from './new-look.ts';\n", 1],
  ]],
  ['e2e/web/STORY-008-document-type.spec.ts', [
    ["`${k} row height`).toBeGreaterThanOrEqual(48);", "`${k} row height`).toBeGreaterThanOrEqual(36); // for a mouse (STORY-128)", 1],
  ]],
  ['e2e/web/STORY-009-duplicate-file.spec.ts', [
    ['the targets are at least 48 (Skip) and 48 (Save anyway) px; the buttons', 'the targets are at least 48 px on a phone and 36 for a mouse; the buttons', 1],
    ['expect(skip.height).toBeGreaterThanOrEqual(48); expect(save.height).toBeGreaterThanOrEqual(48); if (w === 360)', 'expect(skip.height).toBeGreaterThanOrEqual(w >= 768 ? 36 : 48); expect(save.height).toBeGreaterThanOrEqual(w >= 768 ? 36 : 48); if (w === 360)', 1],
  ]],
  ['e2e/web/STORY-011-metadata-confirm.spec.ts', [
    ['the Change, Change type and banner buttons are at least 48 px high (the banner buttons too), and', 'the Change, Change type and banner buttons are at least 36 px high for a mouse, and', 1],
    ["for (const id of ['upload-person-change', 'upload-type-change']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(48);", "for (const id of ['upload-person-change', 'upload-type-change']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(36);", 1],
    ["for (const id of ['upload-name-keep', 'upload-name-change', 'upload-save']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(48);", "for (const id of ['upload-name-keep', 'upload-name-change', 'upload-save']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(36);", 1],
  ]],
  ['e2e/web/STORY-013-routing.spec.ts', [
    ["  await expect(T(page, 'review-card-title')).toHaveText('Values to check');\n", '', 1],
    ["  await expect(T(page, 'review-card-check')).toHaveText('Check them');\n", "  await expect(T(page, 'review-card-check')).toHaveText('2 values to check'); // one button in the top line (STORY-133)\n", 1],
  ]],
  ['e2e/web/STORY-014-undo-large-text.dev.spec.ts', [
    ["    await page.getByTestId('home-emergency').click();\n    await page.getByTestId(`ec-person-${a}`).click();\n", "    await page.getByTestId('home-emergency').click(); // straight to the card of the person Home shows (STORY-133)\n    await expect(page.getByTestId('ec-title')).toBeVisible();\n", 1],
  ]],
  ['e2e/web/STORY-014-value-review.spec.ts', [
    ['rows 56 (Calm 72), buttons 48 (Calm 64), small controls 48 (Calm 64), status', 'rows 56 (Calm 72, for a mouse 36), buttons 48 (Calm 64, for a mouse 36), small controls the same, status', 1],
    ["const big = mode === 'calm' ? 64 : 48; const small = mode === 'calm' ? 64 : 48;", "const big = mode === 'calm' ? 64 : least(vp.width); const small = big;", 1],
    ["mode === 'calm' ? 72 : 56, `report row ${vp.name} ${mode}`", "mode === 'calm' ? 72 : least(vp.width, 56), `report row ${vp.name} ${mode}`", 1],
    ['    expect(yes!.height).toBeGreaterThanOrEqual(48);\n', '    expect(yes!.height).toBeGreaterThanOrEqual(least(width));\n', 1],
    ["expect((await T(page, 'review-more').boundingBox())!.height).toBeGreaterThanOrEqual(48);\n    for (const id of ['review-crop-bigger', 'review-crop-smaller']) expect((await T(page, id).boundingBox())!.height, id).toBeGreaterThanOrEqual(48);", "expect((await T(page, 'review-more').boundingBox())!.height).toBeGreaterThanOrEqual(least(width));\n    for (const id of ['review-crop-bigger', 'review-crop-smaller']) expect((await T(page, id).boundingBox())!.height, id).toBeGreaterThanOrEqual(least(width));", 1],
    ["import { expect, test", "import { least } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-014-words-whole.dev.spec.ts', [
    ["toBe(calm ? 44 : 32);", 'toBe(calm ? 44 : 30);', 1],
    ["toBe(calm ? 26 : 16);", 'toBe(calm ? 26 : 15);', 1],
    ["    // Standard keeps the title size (16 px at 100%).", '    // Standard keeps the title size (15 px at 100%).', 1],
    ["await T(page, `report-value-change-${w.data.ids.HDL!}`).click();", 'await (await correctButton(page, w.data.ids.HDL!)).click();', 1],
    ["await T(page, `report-value-change-${w.data.ids.TG!}`).click();", 'await (await correctButton(page, w.data.ids.TG!)).click();', 1],
    [': 16 * text / 100;', ': 15 * text / 100;', 1],
    ["At 100% the name is bold.", 'At 100% the name is bold in Calm; in Standard it is medium at every size (STORY-133), so its size shows it.', 1],
    ["await expect.poll(weight).toBe('700');", "await expect.poll(weight).toBe(calm ? '700' : '500');", 1],
    ["toBe(text === 200 ? '500' : '700');", "toBe(text === 200 || !calm ? '500' : '700');", 1],
    ["import { expect, test", "import { correctButton } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-014-zoom-one-spot.dev.spec.ts', [
    ["await page.locator('[data-testid^=\"report-value-change-\"]').first().click();", 'await (await firstCorrect(page)).click();', 1],
    ["import { expect, test", "import { firstCorrect } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-015-report-page-a11y.spec.ts', [
    ['/** Nothing makes the window scroll sideways (the page picture scrolls inside its own box), and every button is tall enough. */\nasync function fits(page: Page, calm: boolean, scope: string, where: string)', '/** Nothing makes the window scroll sideways (the page picture scrolls inside its own box), and every button is tall enough: 48 px on a phone, 36 for a mouse. */\nasync function fits(page: Page, calm: boolean, scope: string, where: string)', 1],
    ["calm ? 64 : 48);\n  expect(small, `targets ${where}`)", "calm ? 64 : least(page.viewportSize()!.width));\n  expect(small, `targets ${where}`)", 1],
    ["await fits(page, calm, '.report-values-section', `report ${at}`);", "await fits(page, calm, calm ? '.report-values-section' : '[data-testid=\"report-values\"]', `report ${at}`);", 1],
    ["await T(page, `report-value-see-${idOf(w, 'GLU')}`).click();", "await (await seeButton(page, idOf(w, 'GLU'))).click();", 1],
    ["import { expect, test", "import { least, seeButton } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-015-report-page-layout.spec.ts', [
    ["      await T(page, `report-value-see-${idOf(w, 'GLU')}`).click();", "      await (await seeButton(page, idOf(w, 'GLU'))).click();", 1],
    ["if (offline) { await context.setOffline(true); await expect(T(page, `report-value-see-${idOf(w, 'GLU')}`)).toHaveText('Needs a connection'); }\n      expect(await T(page, 'report-values').evaluate((e) => e.tagName)).toBe(width < 900 ? 'UL' : 'TABLE');", "if (offline) { await context.setOffline(true); await expect(T(page, 'report-open-offline')).toHaveText('Needs a connection'); }\n      await expect(T(page, 'report-values')).toHaveAttribute('role', 'listbox'); // one list to choose from, in the order of the paper (STORY-133)", 1],
    ["toHaveText('150 to 199 mg/dL');", "toHaveText('150 to 199'); // the unit stands beside the value", 1],
    ['[data-testid="report-values"] :is(.range-chip, .report-chip)', '[data-testid="report-values"] .look-note', 1],
    block("test('STORY-015 AC3 360: on a card, the status and the chip under it have a gap'", "test('STORY-015 AC3 each page of a report", `test('STORY-015 AC3 360: in a row, the status and the word "Unverified" do not touch', async ({ page }) => {
  requireEnv();
  const w = await seedReviewWorld(db());
  await page.setViewportSize({ width: 360, height: 800 });
  await signInAs(page, 'owner');
  await page.goto(\`/reports/\${docOf(w, 'A')}\`);
  const id = idOf(w, 'HDL');
  await expect(T(page, \`report-value-unverified-\${id}\`)).toHaveText('Unverified');
  const a = (await T(page, \`report-value-status-\${id}\`).boundingBox())!; const b = (await T(page, \`report-value-unverified-\${id}\`).boundingBox())!;
  expect(b.y >= a.y + a.height - 1 ? b.y - a.y - a.height : b.x - a.x - a.width).toBeGreaterThanOrEqual(0);
  expect(b.y >= a.y + a.height - 1 || b.x - a.x - a.width >= 3).toBe(true); // a space between them on one line
});

`),
    ["  await expect(T(page, 'report-pages-title')).toHaveText('Pages');\n", '', 1],
    ["'[data-testid=\"report-values\"] .range-chip'", "'[data-testid=\"report-values\"] .look-note'", 1],
    ["import { expect, test", "import { seeButton } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-015-report-page-privacy.spec.ts', [
    ['await T(page, `report-value-see-${row}`).click();', 'await (await seeButton(page, row)).click();', 1],
    ["import { expect, test", "import { seeButton } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-015-report-table-width.dev.spec.ts', [
    ['and the values are a table element (web)', 'and the values are one list to choose from (web)', 1],
    ["toHaveText('92 mL/min/1.73 m2');\n      if (offline) { await context.setOffline(true); await expect(T(page, `report-value-see-${idOf(w, 'TG')}`)).toHaveText('Needs a connection'); }\n      expect(await T(page, 'report-values').evaluate((e) => e.tagName)).toBe('TABLE');\n      if (width <= 1024) await expect(T(page, 'report-values')).toHaveCSS('display', 'block');\n      if (width >= 1100) await expect(T(page, 'report-values')).toHaveCSS('display', 'table');\n", "toHaveText('92');\n      await expect(T(page, `report-value-${idOf(w, 'LONGUNIT')}`)).toContainText('mL/min/1.73 m2');\n      if (offline) { await context.setOffline(true); await expect(T(page, 'report-open-offline')).toHaveText('Needs a connection'); }\n      await expect(T(page, 'report-values')).toHaveAttribute('role', 'listbox');\n", 1],
    block('      // drawn as a table it also fits its own box', '    });\n  }\n}', "      // and nothing is wider than its row\n      expect(await T(page, 'report-values').locator('[role=\"option\"]').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).length)).toBe(0);\n"),
  ]],
  ['e2e/web/STORY-015-report-values.spec.ts', [
    ["      expect(asked, 'reading the report opens no file').toEqual([]);\n      const see = T(page, `report-value-see-${glu}`);\n      await expect(see).toHaveText('See on report');\n      await see.click();\n", "      // in Standard on a laptop the paper stands beside the values, so the file is asked for when the report opens, once (STORY-133)\n      const beside = !calm && width === 1280;\n      if (beside) await expect(T(page, 'report-paper-open')).toBeVisible(); else expect(asked, 'reading the report opens no file').toEqual([]);\n      const see = await seeButton(page, glu);\n      if (!beside) await expect(see).toHaveText('See on report');\n      await see.click();\n", 1],
    ["await expect.poll(() => focused(page)).toBe(`report-value-see-${glu}`);\n      await see.click();", 'const back = await afterBack(page, glu);\n      await expect.poll(() => focused(page)).toBe(back);\n      await (await seeButton(page, glu)).click();', 1],
    ["await T(page, `report-value-see-${idOf(w, 'LDL')}`).click();", "await (await seeButton(page, idOf(w, 'LDL'))).click();", 1],
    ["import { expect, test", "import { afterBack, seeButton } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-114-report-list-and-signed.spec.ts', [
    ['  const button = T(page, `report-value-change-${p.id}`);\n  await button.click();\n', '  await (await correctButton(page, p.id)).click();\n', 1],
    ["import { expect, test", "import { correctButton } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-114-sheet-picture.dev.spec.ts', [
    ["await page.locator('[data-testid^=\"report-value-change-\"]').first().click();", 'await (await firstCorrect(page)).click();', 1],
    ["import { expect, test", "import { firstCorrect } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-114.dev-report-signed.spec.ts', [
    ['  const button = T(page, `report-value-change-${p.id}`);\n', '  const button = await correctButton(page, p.id);\n', 1],
    ["import { expect, test", "import { correctButton } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
];

const out = [];
const fail = (why) => { process.stderr.write(`${why}; nothing written\n`); process.exit(1); };
const count = (text, part) => text.split(part).length - 1;
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  const before = readFileSync(path, 'utf8');
  let text = before;
  // a file is done when the new text of its first change is there and the old one is not
  const first = subs[0];
  const done = Array.isArray(first) ? (!before.includes(first[0]) || first[1].includes(first[0])) && before.includes(first[1]) : !before.includes(first.start) && before.includes(first.text);
  if (done) { out.push([path, null, file]); continue; }
  for (const s of subs) {
    if (Array.isArray(s)) {
      const [a, b, n] = s;
      if (count(text, a) !== n) fail(`${file}: expected "${a}" ${n} times, found it ${count(text, a)} times`);
      text = text.split(a).join(b);
    } else {
      const i = text.indexOf(s.start);
      const j = text.indexOf(s.end, i);
      if (i < 0 || j < 0 || count(text, s.start) !== 1) fail(`${file}: the part from "${s.start}" to "${s.end}" is not there once`);
      text = text.slice(0, i) + s.text + text.slice(j);
    }
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (text === null) process.stdout.write(`already applied ${file}\n`);
  else if (check) process.stdout.write(`would change ${file}\n`);
  else { writeFileSync(path, text); process.stdout.write(`changed ${file}\n`); }
}
