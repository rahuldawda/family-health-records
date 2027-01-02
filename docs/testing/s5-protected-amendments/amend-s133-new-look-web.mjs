#!/usr/bin/env node
// Amendment for STORY-133: the web app in the new look (owner, 1 Jan 2027; docs/design/look/components.md; docs/stories/STORY-133.md). Left unapplied; the team lead applies it with the code of STORY-133, AFTER
// amend-121-sidebar, amend-s129-regular-sizes, amend-s130-range-bar and amend-s132-new-look. It takes the place of amend-128-laptop-sizes, which is then not applied.
// CHANGED ASSERTIONS, so the qa-lead has to agree. What changes, and where it is checked now:
//   1. Four colours (Green, Wine, Blue, Graphite) in place of Cool and Warm. Each of the eight sets is still compared with the palette, value by value.
//   2. The app has its own two font files, served from our own origin; Calm keeps the font of the device.
//   3. The emergency card: the blood group is drawn and said in words, the contact stands on the card before the conditions and medicines, the date of the last change is the last line.
//   4. The bar of a phone is Home, Reports, Add, Trends, Family; the chosen one is darker and heavier, without a pill. Settings and Activity stand behind the name on Home. There is no "More".
//   5. Sizes. On a laptop a control is 36 px or more for a mouse (48 for a finger), a list row 32; on a phone 48. Calm keeps its own (64, 72). Text in Standard is 14 and 15 px, no more 16.
//   6. Home in Standard is rows in three groups with the chosen result large beside them (laptop) or the rows alone (phone), all of them at once: no "Show all". What the old tests say of a card is asserted in Calm, unchanged,
//      and of the rows in the tests of STORY-133. STORY-028 AC-8: "See on report" on Home is the date, a link (clinical decision, 2 January 2027). The sentence "Down 15 since ..." is in Calm only.
//   7. "Values to check" is one button: "6 values to check" in the top line of Standard, "Check 6 values" in Calm.
//   8. One report in Standard: the facts of its head are in the top line and behind the three dots; the old head is asserted in Calm. On a laptop the paper stands beside the values, so the file is asked for when the report
//      opens: one request and one "opened" in Activity for a visit, also without "See on report"; a download is a second one. "Correct" stands over the paper; on a phone both ways open under the row.
//   9. Trends in Standard: "Find a test" is there, on a laptop at the end of the top line; no list button for one test; the page of one test is the list of its results with the dates as links. Points and the table of a chart are asserted in the chart of several tests and in Calm.
//  10. "Emergency card" on Home opens the card of the person Home shows with one press (owner, 1 January 2027); the list of people is opened from Family, or in Calm.
//  11. Settings in Standard is one page: colour, light or dark, size and layout are chosen there and apply at once, without Save.
//  12. Family in Standard says the role of a person with a sign-in; a person without one has no word there. The chosen person stands beside the list.
//  13. A status is a sign and a word in its colour, without a pill, in both looks (OD-068): contrast is measured on the surface it stands on, 4.5 or more.
//  14. The short disclaimer with "Read more" in both looks (compliance, 1 January 2027); the whole text is behind it.
//  15. The name of a person is the title on a phone's Home and may take two lines there; the card beside it stays. In Calm the name and "Settings" stand on one line.
//  16. STORY-107 AC7: the old check of the Trends list is for Calm; Standard has the qa-lead's own test at 1280 and 390 (no range in numbers, spoken, limits as lines). The spoken name of a row has the range in it.
//  17. STORY-127: "Typed by hand" is read in the row of the value and in the list of results; the page of the paper opens with a press on the paper beside the values.
//  18. The chosen tab in Calm has the pill in the colour `chip`; "Show all" and the list button of Calm are as before.
//  19. The Saved page in Standard (clinical decision, 2 January 2027): what was read and how many wait are not said in lines; the filled button says "Check 3 values", a person who may not check reads "3 values to check", and
//      "Done" is words beside it. The old sentences, the outlined button and its kept room are asserted in Calm, unchanged. "25 values in Trends, unverified." is the new sentence of both looks.
//  20. Leaving the check of a report with ticks: "1 ticked value is not saved." says what is lost (the same decision).
//  21. Line 2 of a chart is green instead of brown, which was nearly the colour of High (design audit A3). Contrast and distance are checked as before.
//  22. STORY-027 AC-2: the names are no longer written at the ends of the lines, in Standard AND in Calm (team lead, 2 January 2027): a name stood beside the wrong line. Each name stands once in the list beside the chart, or
//      right under it, with the colour and the pattern of its line.
//  23. STORY-026 AC-6: in Standard the key explains only the marks that are in the chart; Calm keeps all six.
//  24. Every button on a laptop is 40 high, "Add a report" too (it was 36): one height for both apps, components.md section 13.
//  25. The title of a value's sheet in Standard is 24 in the display font, weight 400, as every title under a way back (components.md section 13, design-manager, 2 January 2027). That the longest name stays whole at 320 and 360 and 200% is checked as before.
//  26. "This file is already saved for ..." in Standard is drawn as every notice: white, no line (design-manager, 2 January 2027; components.md section 13). It is still neutral: nothing in it has the colour of an error. Calm keeps its box.
//  27. STORY-028 AC-7: when the results and the count fail together, Home says it once (design audit A7); "Try again" asks for both, so the count is there with the results: "1 value to check".
//      That only the count fails, and the results then say how many wait, is checked for Standard in apps/web/test/STORY-133.home-count-failed.test.tsx and for Calm where it was.
//  28. STORY-028 AC-6: at 1280 the small rows stand in three columns, so that every result is in view at 1280 x 800 (design audit A10). One column at 360 and two at 768 as before.
//  29. STORY-057 AC-6: "This saves a copy on this device ..." is said with "Look in your browser's downloads.", when the copy is there (compliance and design audit A13). That the family sees the opening stands over the page from the start.
//  30. STORY-058: a row of the menu of people is 48 high for a finger, no more 56, and 36 or more from 768 px, as agreed before (components.md sections 3 and 13). Calm keeps 72.
//  31. STORY-071: with no connection the notice at the top says so and the page shows "Try again"; "Activity is available when online" is there for a screen reader (components.md section 13, Offline).
//  32. STORY-108: on a report in Standard the sentences "... are in Trends" and "... were read, they are waiting" are gone (clinical decision, 2 January 2027): the button says "6 values to check" and each row "To check" or
//      "Unverified". Nothing on the page says that a waiting value is in Trends. Calm keeps the sentences; they are checked there in STORY-057.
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
/** In the part that begins with `after` (there once), the first `a` becomes `b`. */
const near = (after, a, b) => ({ after, a, b });

// [file, [[old, new, how often the old text is in the file] or block(...) or near(...)]]; applied in order
const PLAN = [
  ['apps/web/test/STORY-102.appearance-boot.test.ts', [
    ["it.each(['cool', 'warm'].flatMap(", "it.each(['green', 'wine', 'blue', 'graphite'].flatMap(", 1],
    ["    'STORY-102 AC2 AC12 %s: the defaults, and no error', (_n, stored) => {\n      const r = boot(stored);\n      expect(r.attrs).toEqual({ 'data-palette': 'cool' });", "    'STORY-102 AC2 AC12 %s: the defaults, and no error', (_n, stored) => {\n      const r = boot(stored);\n      expect(r.attrs).toEqual({ 'data-palette': 'green' });", 1],
    ["['unknown values', '{\"palette\":\"pink\",\"mode\":\"dim\"}'],", "['unknown values', '{\"palette\":\"pink\",\"mode\":\"dim\"}'], ['a colour of before, cool', '{\"palette\":\"cool\",\"mode\":\"system\"}'], ['a colour of before, warm', '{\"palette\":\"warm\",\"mode\":\"system\"}'],", 1],
  ]],
  ['apps/web/test/STORY-102.appearance-screen.test.tsx', [
    ['STORY-102 AC4 AC19 Calm or Standard, then Colours, then Mode, Save last, with no note', 'STORY-102 AC4 AC19 Calm or Standard, then the colour, then light or dark, Save last, with no note', 1],
    ["toEqual(['Size and layout', 'Colours', 'Mode'])", "toEqual(['Size and layout', 'Colour', 'Light or dark'])", 2],
    ["'palette=cool', 'palette=warm',", "'palette=green', 'palette=wine', 'palette=blue', 'palette=graphite',", 1],
    ['STORY-102 AC1 defaults are Cool and Same as device', 'STORY-102 AC1 defaults are Green and Same as device', 1],
    ["toEqual(['standard', 'cool', 'system'])", "toEqual(['standard', 'green', 'system'])", 1],
    ["['appearance-selected-cool', 'Selected', 'true']", "['appearance-selected-green', 'Selected', 'true']", 1],
    ["expect(previews.map((e) => [e.tag, e.attrs['data-preview'], e.attrs['aria-hidden'], e.attrs['focusable'], text(e)])).toEqual([['svg', 'cool', 'true', 'false', ''], ['svg', 'warm', 'true', 'false', '']]);", "expect(previews.map((e) => [e.attrs['data-preview'], e.attrs['aria-hidden'], text(e)])).toEqual(['green', 'wine', 'blue', 'graphite'].map((p) => [p, 'true', ''])); // a small card (STORY-133)", 1],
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
    ['STORY-051 AC4 name as the heading, "Updated <date>", then blood group, allergies, conditions, medicines, contact, in that DOM order, then the disclaimer', 'STORY-051 AC4 STORY-133 AC9 name as the heading, then blood group, allergies, contact, conditions, medicines and "Updated <date>", in that DOM order, then the disclaimer', 1],
    ["const order = ['ec-title', 'ec-last-updated', 'ec-blood-group', 'ec-allergies', 'ec-conditions', 'ec-medicines', 'ec-contact', 'ec-call'].map(at);", "const order = ['ec-title', 'ec-blood-group', 'ec-allergies', 'ec-contact', 'ec-contact-phone', 'ec-conditions', 'ec-medicines', 'ec-last-updated', 'disclaimer-footer'].map(at);", 1],
    ["expect(tag(html, 'ec-title')).toMatch(/^<h1\\b/); expect(text(html, 'ec-last-updated')).toBe(fmt(cat.emergency.lastUpdated!, { date: '19 Dec 2026' }));\n    expect(at('ec-call')).toBeLessThan(at('disclaimer-footer'));", "expect(tag(html, 'ec-title')).toMatch(/^<h2\\b/); expect(text(html, 'ec-page-title')).toBe(cat.emergency.whoseTitle); expect(text(html, 'ec-last-updated')).toBe('Updated 19 Dec 2026');\n    expect(text(html, 'ec-blood-group')).toBe('O positive'); // said in words; the drawn sign is for the eye\n    // on a laptop the number itself is the way to call, on a phone a button that stays at the end of the window\n    const wide = view({ laptop: true }); expect(tag(wide, 'ec-call')).toMatch(/^<a\\b/); expect(wide.indexOf('data-testid=\"ec-call\"')).toBeLessThan(wide.indexOf('data-testid=\"ec-conditions\"')); expect(tag(html, 'ec-call')).toMatch(/^<a\\b/);", 1],
  ]],
  // what the Saved page says in whole sentences is Calm's (point 19); Standard has its own test in STORY-133.saved-words
  ['apps/web/test/STORY-108.saved-screen-values.test.tsx', [
    ['<UploadSaved result={R(values) as never} personName="Asha Synthetic"', '<UploadSaved look="calm" result={R(values) as never} personName="Asha Synthetic"', 2],
    ['toBe(cat.values.allInTrends_one);', 'toBe(n(cat.values.allInTrends_one!, 1));', 1],
  ]],
  ['apps/web/test/STORY-108.saved-screen.test.tsx', [
    ['<UploadSaved result={(await savedResult(c)) as never}', '<UploadSaved look="calm" result={(await savedResult(c)) as never}', 1],
  ]],
  ['apps/web/test/STORY-108.dev-upload-followups.test.tsx', [
    ['<UploadSaved result={result(toCheck)}', '<UploadSaved look="calm" result={result(toCheck)}', 1],
  ]],
  ['apps/web/test/STORY-108.strings.test.ts', [
    ["'It is in Trends, marked \"Unverified\". Compare it with your own copy.'", "'{{count}} value in Trends, unverified. Compare it with your own copy.'", 1],
    ["'They are in Trends, marked \"Unverified\". Compare them with your own copy.'", "'{{count}} values in Trends, unverified. Compare them with your own copy.'", 1],
    ["'{{count}} of them is in Trends, marked \"Unverified\". Compare it with your own copy.'", "'{{count}} value in Trends, unverified. Compare it with your own copy.'", 1],
    ["'{{count}} of them are in Trends, marked \"Unverified\". Compare them with your own copy.'", "'{{count}} values in Trends, unverified. Compare them with your own copy.'", 1],
  ]],
  ['apps/web/test/STORY-122.simpler-words.test.tsx', [
    ['<UploadSaved result={{ ...upload,', '<UploadSaved look="calm" result={{ ...upload,', 2],
  ]],
  ['apps/web/test/STORY-122.less-text.test.tsx', [
    // on the card the name and the relationship are one line, "Ravi, Son"; what is missing of the name or the number is said
    block("  it('STORY-122 AC16 the name, the relationship and the number, which is a link to call; their labels are only spoken'", '\n});', `  it('STORY-122 AC16 STORY-133 AC9 the name, the relationship and the number, which is a link to call, need no label', () => {
    const all = card({ name: 'Ravi', relationship: 'Son', phone: '+91 98765 43210' });
    expect(seen(all)).toMatch(/^Ravi, Son\\|\\+91 98765 43210\\|/); expect(seen(all)).not.toMatch(/Name|Relationship|Phone/);
    expect(all).toMatch(/data-testid="ec-contact-phone"[^>]*><a href="tel:/);
  });
  it('STORY-122 AC16 STORY-133 AC9 a missing relationship leaves no gap; a missing name or number is said', () => {
    expect(seen(card({ name: 'Ravi', phone: '+91 98765 43210' }))).toMatch(/^Ravi\\|\\+91/);
    expect(seen(card({ phone: '+91 98765 43210' }))).toMatch(/^Not recorded\\|\\+91/);
    expect(seen(card({ name: 'Ravi', relationship: 'Son' }))).toMatch(/^Ravi, Son\\|Not recorded/);
  });`),
  ]],
  ['apps/web/test/STORY-051.emergency-design-fixes.test.tsx', [
    block("  it('STORY-051 the contact has one h2 heading", "  it('STORY-051 a person with no age", "  it('STORY-051 STORY-133 AC9 the parts of the card are h3 under the name, what stands beside it is h2, and the number is there to read and copy where the computer cannot call', () => {\n    const html = view({ laptop: true }); expect(html).toMatch(/<h2[^>]*data-testid=\"ec-title\"[^>]*>Ravi Synthetic<\\/h2>/);\n    expect([...html.matchAll(/<h3[^>]*>([^<]*)<\\/h3>/g)].map((m) => m[1])).toEqual(['Blood group', 'Allergies', 'Emergency contact']);\n    expect([...html.matchAll(/<h2[^>]*>([^<]*)<\\/h2>/g)].map((m) => m[1])).toEqual(['Ravi Synthetic', 'Conditions', 'Medicines']);\n    expect(html).toMatch(/data-testid=\"ec-contact-phone\"[^>]*>(?:<a[^>]*>)?\\+91 98765 43210</);\n  });\n"),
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
    ['the targets are at least 48 (Skip) and 48 (Save anyway) px; the buttons', 'the targets are at least 48 px on a phone and 40 for a mouse; the buttons', 1],
    ['expect(skip.height).toBeGreaterThanOrEqual(48); expect(save.height).toBeGreaterThanOrEqual(48); if (w === 360)', 'expect(skip.height).toBeGreaterThanOrEqual(w >= 768 ? 40 : 48); expect(save.height).toBeGreaterThanOrEqual(w >= 768 ? 40 : 48); if (w === 360)', 1],
    ['plantAndSweep, record, rgb, saveFirst, TOKEN, warningIds,', 'plantAndSweep, record, saveFirst, warningIds,', 1], // no longer used
    // the repeat box is a notice like every other (point 26): white without a line, still neutral, and nothing in it has the colour of an error
    ['the surfaceContainerHigh background and the outline border, not the error container;', 'the white of a notice without a line, nothing in the colour of an error;', 1],
    ["expect(st.bg).toBe(rgb(TOKEN.surfaceContainerHigh)); expect(st.bg).not.toBe(rgb(TOKEN.errorContainer)); expect(st.border).toBe(rgb(TOKEN.outline)); expect(st.width).toBe('1px');", "expect(st.bg).toBe('rgb(255, 255, 255)'); expect(st.width).toBe('0px');\n    const red = await id(page, 'upload-repeat').evaluate((e) => { const probe = document.createElement('i'); probe.style.color = 'var(--color-error)'; e.append(probe); const c = getComputedStyle(probe).color; probe.remove(); return [...e.querySelectorAll('*')].filter((x) => getComputedStyle(x).color === c).length; }); expect(red, 'nothing in it has the colour of an error').toBe(0);\n   ", 1],
  ]],
  ['e2e/web/STORY-011-metadata-confirm.spec.ts', [
    ['the Change, Change type and banner buttons are at least 48 px high (the banner buttons too), and', 'the Change, Change type and banner buttons are at least 36 px high for a mouse, and', 1],
    ["for (const id of ['upload-person-change', 'upload-type-change']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(48);", "for (const id of ['upload-person-change', 'upload-type-change']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(36);", 1],
    ["for (const id of ['upload-name-keep', 'upload-name-change', 'upload-save']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(48);", "for (const id of ['upload-name-keep', 'upload-name-change', 'upload-save']) expect((await page.getByTestId(id).boundingBox())!.height, id).toBeGreaterThanOrEqual(36);", 1],
  ]],
  ['e2e/web/STORY-013-routing.spec.ts', [
    ["  await expect(T(page, 'review-card').getByRole('heading')).toHaveText('2 values to check'); // the count is the heading\n", '', 1],
    ["  await expect(T(page, 'review-card-check')).toHaveText('Check them');\n", "  await expect(T(page, 'review-card-check')).toHaveText('2 values to check'); // one button in the top line (STORY-133)\n", 1],
  ]],
  ['e2e/web/STORY-127-check-whole-report.spec.ts', [
    ["toHaveText('You have 1 ticked value.');", "toHaveText('1 ticked value is not saved.');", 1],
    // on a laptop the paper stands beside the values and opens large with a press; a test's page is the list of its results
    ["import { chooseLookSql } from './support/look.ts';\n", "import { chooseLookSql } from './support/look.ts';\nimport { seeButton } from './support/new-look.ts';\n", 1],
    ["  await expect(T(page, `report-value-status-${id}-chip-typed`)).toHaveText('Typed by hand');\n", "  await expect(T(page, `report-value-${id}`)).toContainText('Typed by hand');\n", 1],
    ["  await T(page, `report-value-see-${id}`).click();\n", "  await (await seeButton(page, id)).click();\n", 1],
    ["  await T(page, 'trend-list-toggle-1').click();\n  await expect(T(page, `trend-table-status-${id}-chip-typed`)).toHaveText('Typed by hand');\n", "  await expect(T(page, `trend-result-${id}`)).toContainText('Typed by hand');\n", 1],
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
    [': 16 * text / 100;', ': 24 * text / 100;', 1], // a title under a way back is 24 (components.md section 13; point 25)
    ["At 100% the name is bold.", 'At 100% the name is bold in Calm; in Standard it is medium at every size (STORY-133), so its size shows it.', 1],
    ["await expect.poll(weight).toBe('700');", "await expect.poll(weight).toBe(calm ? '700' : '500');", 1],
    ["toBe(text === 200 ? '500' : '700');", "toBe(!calm ? '400' : text === 200 ? '500' : '700');", 1],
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
  ['e2e/web/STORY-025-timeline.spec.ts', [
    ["      if (id === 'add-report') break;\n", "      if (id === `reports-row-${reportId('undated')}`) break; // the last row; \"Add a report\" stands in the top line, before the list (STORY-133)\n", 1],
    ["toBeGreaterThanOrEqual(look === 'calm' ? 96 : 56);", "toBeGreaterThanOrEqual(look === 'calm' ? 96 : least(vp.width, 56));", 1],
    ["import { expect, test", "import { least } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-026-latest-status.dev.spec.ts', [
    ["      expect(title!.y - (back!.y + back!.height), `${at}: space under Back`).toBeGreaterThanOrEqual(11.5);\n", "      if (look === 'calm') expect(title!.y - (back!.y + back!.height), `${at}: space under Back`).toBeGreaterThanOrEqual(11.5);\n      else expect(Math.max(title!.x - (back!.x + back!.width), title!.y - (back!.y + back!.height)), `${at}: the arrow stands before the title, or over it where there is no room, and keeps off it (STORY-133)`).toBeGreaterThanOrEqual(-0.5);\n", 1],
  ]],
  ['e2e/web/STORY-026-signed-newest.spec.ts', [
    near("test('STORY-028 Home shows the newer", '  await home(page);', "  await inCalm(db(), fam.owner.userId); // the cards of Calm; what Standard draws is in STORY-133\n  await home(page);"),
    block("  await expect(T(page, 'trends-row-latest-LDL_C')).toContainText('<50 mg/dL');", "  await T(page, 'trends-row-LDL_C').click();", "  await expect(T(page, 'trends-row-latest-LDL_C')).toHaveText('<50');\n  await expect(T(page, 'trends-row-LDL_C')).toHaveAccessibleName(/under 50 milligrams per decilitre, Report range under 100 mg\\/dL, 2 results$/);\n  await expect(T(page, 'trends-row-status-LDL_C')).toHaveText('In range');\n\n"),
    ["  await T(page, 'trends-row-LDL_C').click();\n", "  await T(page, 'trends-row-LDL_C').click();\n  await expect(T(page, 'trend-title')).toBeVisible();\n  await expect(T(page, 'trend-loading')).toHaveCount(0);\n  await toPoints(page);\n", 1],
    ["await expect(T(page, 'trends-row-status-HDL_C-word')).toHaveText(\"Can't tell if High or Low\");", "await expect(T(page, 'trends-row-status-HDL_C')).toHaveText('Not sure, see the report');", 1],
    near("test('STORY-026 a test with only signed results", "T(page, `trend-row-${idOf('only')}`)", "T(page, `trend-result-${idOf('only')}`)"),
    ["import { expect, test", "import { inCalm, toPoints } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-027-multi-marker.spec.ts', [
    ["  // direct labels: each name is written inside the chart, at the end of its line\n  const inside = (await chart(page).evaluate((el) => el.textContent ?? '')).replace(/\\s+/g, ' ');\n  for (const re of Object.values(NAMES)) expect(inside).toMatch(re);\n", "  // each name stands once, in the list beside its line's colour and pattern (point 22)\n  const named = await Promise.all(entries.map((e) => textOf(e))); for (const re of Object.values(NAMES)) expect(named.filter((s) => re.test(s)), String(re)).toHaveLength(1);\n", 1],
  ]],
  ['e2e/web/STORY-026-trend-chart.spec.ts', [
    // only the marks that are in the chart are explained in Standard (point 23); all six in Calm
    ["  // the key row has the six fixed words (contract section 2), and each explains a shape in words\n  const key = await textOf(T(page, 'trend-key-1'));\n  for (const s of ['Circle: in range', 'Triangle up: High', 'Triangle down: Low', 'Diamond: No range on report', 'Hollow: Unverified', 'Broken link: Source deleted']) expect(key, s).toContain(s);\n", "  // the key row explains in words each shape that is in the chart, and no other (STORY-133)\n  const key = await textOf(T(page, 'trend-key-1'));\n  for (const s of ['Circle: in range', 'Triangle up: High', 'Hollow: Unverified']) expect(key, s).toContain(s);\n  for (const s of ['Triangle down: Low', 'Diamond: No range on report', 'Broken link: Source deleted']) expect(key, s).not.toContain(s);\n", 1],
    near("test('STORY-026 AC-8 Calm: presets as cards", "  const box = await chart(page).boundingBox();\n", "  const key = await textOf(T(page, 'trend-key-1')); // Calm has all six words (STORY-026 AC-6)\n  for (const s of ['Circle: in range', 'Triangle up: High', 'Triangle down: Low', 'Diamond: No range on report', 'Hollow: Unverified', 'Broken link: Source deleted']) expect(key, s).toContain(s);\n  const box = await chart(page).boundingBox();\n"),
    near("test('STORY-026 AC-8 whose chart it is", "toHaveText('For Olive Owner (you)');", "toHaveText('Olive Owner'); // beside the title (STORY-133)"),
    ['toHaveText(`For ${NAMES.other}`);', 'toHaveText(NAMES.other);', 1],
    ["await expectBox(T(page, id), 44, id);\n    for (const e of await legendEntries(page).all()) await expectBox(e, 44, 'legend entry');\n    const small", "await expectBox(T(page, id), least(v.width, 44), id);\n    for (const e of await legendEntries(page).all()) await expectBox(e, least(v.width, 44), 'legend entry');\n    const small", 1],
    ["import { expect, test", "import { least } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-026-trends-layout.spec.ts', [
    ['for (const [big, size] of [[false, 16], [true, 32]] as const)', 'for (const [big, size] of [[false, 12], [true, 24]] as const)', 1],
  ]],
  ['e2e/web/STORY-026-trends-scroll.dev.spec.ts', [
    ["await there(page, last, () => chartReady(page), 'trend-back', at);", "await there(page, last, async () => { await expect(page.getByTestId('trend-title')).toBeVisible(); await expect(page.getByTestId('trend-loading')).toHaveCount(0); }, 'trend-back', at);", 1],
    ['import { chartReady, expectTabState, seedTrendsWorld }', 'import { expectTabState, seedTrendsWorld }', 1],
  ]],
  ['e2e/web/STORY-028-health-summary.spec.ts', [
    // one failure is said once on Home, and the count is asked for again with the results (point 27)
    ["  await expectSummaryState(page, 'error');\n  await expect(T(page, 'review-card-error')).toBeVisible();\n  fail = false;", "  await expectSummaryState(page, 'error');\n  await expect(T(page, 'review-card-error')).toHaveCount(0);\n  fail = false;", 1],
    ["  await expectSummaryState(page, 'content');\n  await expect(T(page, 'review-card-error')).toBeVisible();\n  await expect(T(page, 'summary-waiting-more')).toHaveText('1 more to check');\n", "  await expectSummaryState(page, 'content');\n  await expect(T(page, 'review-card-check')).toHaveText('1 value to check');\n  await expect(T(page, 'summary-waiting-more'), 'the number is said once').toHaveCount(0);\n", 1],
    ["when the Values to check card cannot be read, the summary still says that a value waits (web)", 'when neither the results nor the count can be read, Home says it once, and "Try again" brings both (web)', 1],
    // three columns of small rows beside the sidebar from 62 rem (point 28)
    ["1280 two columns of cards in the left part (Chromium only)", "1280 three columns of small rows (Chromium only)", 1],
    ["  await page.setViewportSize({ width: 1280, height: 900 });\n  expect(new Set(await lefts()).size).toBe(2);\n", "  await page.setViewportSize({ width: 1280, height: 900 });\n  expect(new Set(await lefts()).size).toBe(3);\n", 1],
    // the cards of Home are Calm's now: what is asserted of a card is asserted there, unchanged
    ...["test('STORY-028 AC-1 the owner", "test('STORY-028 AC-4 a High potassium", "test('STORY-028 AC-4 the status colour", "test('STORY-028 AC-2 AC-3 latest 130", "test('STORY-028 AC-1 a value reported in mmol/L", "test('STORY-028 AC-7 an auto_accepted latest value", "test('STORY-028 over the caps", "test('STORY-028 pressing a card opens", "test('STORY-028 keyboard: Tab reaches each card", "test('STORY-028 forced colours", "test('STORY-028 the config the page uses"]
      .map((title) => near(title, '  await open(page, ', '  await inCalm(db(), fam().owner.userId); // STORY-133: the cards are in Calm\n  await open(page, ')),
    // OD-068: in Calm too a status is a sign and a word in its colour on the card, without a pill
    ["  // STORY-106 AC1: the word is in the status onContainer on the status container; the icon is in the status fg\n", '  // the word and its sign are in the colour of the status, on the card (components.md section 4; OD-068)\n', 1],
    ["    const fill = getComputedStyle(pill).backgroundColor;\n", "    const fill = getComputedStyle(pill.closest('.summary-panel')!).backgroundColor;\n", 1],
    ["    expect(got.word, role).toBe(rgb(color.light[`${role}OnContainer`]));\n    expect(got.fill, role).toBe(rgb(color.light[`${role}Container`]));\n", "    expect(got.word, role).toBe(tokenColor(role));\n    expect(got.fill, role).toBe(rgb(color.light.surfaceContainer));\n", 1],
    ['    expect(got.contrast, `${role} word on its pill`).toBeGreaterThanOrEqual(8.5);', '    expect(got.contrast, `${role} word on the card`).toBeGreaterThanOrEqual(4.5);', 1],
    ["  await expect(T(page, 'summary-waiting-more')).toHaveText('2 more to check');\n", '', 1], // the button in the top line says it
    near("test('STORY-028 AC-7 the owner\\'s own pending value", "toHaveText('Check it');", "toHaveText('1 value to check'); // one button in the top line (STORY-133)"),
    ['toHaveText(CANARY.text);', 'toHaveText(grouped(CANARY.text));', 1],
    ["    const s = oracle('main');\n    expect(await cardIds(page, 'summary-out')).toEqual(s.out.map((c) => c.code));\n    expect(await cardIds(page, 'summary-latest')).toEqual(s.latest.map((c) => c.code));", "    const g = homeGroups(oracle('main')); // every test that is High or Low, then every one in range (STORY-133)\n    expect(await cardIds(page, 'summary-out')).toEqual(g.out.map((r) => r.card.code));\n    expect((await cardIds(page, 'summary-latest')).sort()).toEqual(g.inRange.map((r) => r.card.code).sort());", 1],
    ["[...root.querySelectorAll('*')].filter((e) => {", "[...root.querySelectorAll('*')].filter((e) => { if (e.closest('.visually-hidden')) return false; /* read, not seen */", 1],
    ["      await T(page, 'summary-out-more').click();\n      await expectSummaryAxeClean(page, `${look} ${scheme} expanded`);", "      if (look === 'calm') { await T(page, 'summary-out-more').click(); await expectSummaryAxeClean(page, `${look} ${scheme} expanded`); } // Standard shows every row (STORY-133)", 1],
    block("test('STORY-028 Standard Home sizes:", "test('STORY-028 Calm Home: the same", `test('STORY-028 STORY-133 Standard Home sizes: the value of a row and the large value of the chosen one are in the sizes of the look (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'sizes are read from computed style in Chromium only');
  w = await seedSummaryWorld(db());
  await open(page, 'owner');
  const of = (id: string) => T(page, id).evaluate((e) => ({ size: getComputedStyle(e).fontSize, weight: getComputedStyle(e).fontWeight }));
  expect(await of('summary-value-K')).toEqual({ size: '24px', weight: '400' });
  expect(await of('summary-panel-value')).toEqual({ size: '56px', weight: '400' });
});
`),
    block("test('STORY-028 Standard Home targets:", "test('STORY-028 keyboard: Tab", `test('STORY-028 STORY-133 Standard Home targets: a row at least 44 tall for a mouse and 48 on a phone (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'targets are read by bounding box in Chromium only');
  w = await seedSummaryWorld(db(), { with: ['many'] });
  await open(page, 'owner', { id: w.people.many!, name: NAMES.many });
  for (const width of [1280, 360]) {
    await page.setViewportSize({ width, height: 900 });
    for (const id of await cardIds(page, 'summary-out')) expect((await T(page, \`summary-card-\${id}\`).boundingBox())!.height, \`\${id} \${width}\`).toBeGreaterThanOrEqual(width === 360 ? 48 : 44);
  }
});

`),
    ["import { expect, test, type Page } from '@playwright/test';", "import { expect, test, type Page } from '@playwright/test';\nimport { grouped, homeGroups } from '../../packages/core/src/insights/home-groups.ts';\nimport { inCalm } from './support/new-look.ts';", 1],
  ]],
  // the ways through the app that the specs share
  ['e2e/web/support/family.ts', [
    ["  const row = page.getByTestId(`more-${item}`);\n  if (!(await row.isVisible())) await page.getByTestId('nav-more').click();\n  await row.click();\n", "  const side = page.getByTestId(`nav-${item}`); // STORY-128, STORY-133: in the sidebar; on a phone Family is in the bar, and Activity stands behind the name on Home\n  await expect(page.getByTestId('nav-home')).toBeVisible();\n  if (await side.isVisible()) { await side.click(); return; }\n  await behindName(page, 'activity');\n", 1],
    ["import { expect, type", "import { behindName } from './new-look.ts';\nimport { expect, type", 1],
  ]],
  ['e2e/web/support/disclaimer.ts', [
    ["  await page.getByTestId('nav-more').click();\n  await page.getByTestId('more-settings').click();\n", "  await openSettingsByMore(page); // STORY-133: in the account of the sidebar, or behind the name on Home\n", 1],
    ["import { expect, type", "import { openSettingsByMore } from './settings.ts';\nimport { expect, type", 1],
  ]],
  // the emergency card of the person Home shows opens at once; the card of another person is opened after choosing them
  ['e2e/web/STORY-051-emergency-card.spec.ts', [
    ["with a family, the owner opens a card in two clicks, the button then the person, and the web", "with a family, the owner opens the card of the person Home shows in one click, and the web", 1],
    ["const member = fam.members.member!; await seedCard(member.profileId);", 'await seedCard(fam.owner.profileId);', 1],
    ["    await expect(page.getByTestId('ec-whose')).toBeVisible();\n    await page.getByTestId(`ec-person-${member.profileId}`).click(); clicks += 1;\n", '', 1],
    ['expect(clicks).toBe(2);', "expect(clicks).toBe(1);\n    await expect(page.getByTestId('ec-title')).toHaveText(fam.owner.name); // nobody was chosen, so the card says whose it is", 1],
  ]],
  ['e2e/web/STORY-051-emergency-form-end.spec.ts', [
    ["  await page.getByTestId(`ec-person-${a}`).click();\n", "  await expect(page.getByTestId('ec-title')).toBeVisible(); // STORY-133: straight to the card of the person Home shows\n", 1],
  ]],
  ['e2e/web/STORY-051-emergency-newer-card.spec.ts', [
    ["  await page.getByTestId(`ec-person-${a}`).click();\n", '', 3], // STORY-133: straight to the card of the person Home shows
  ]],
  ['e2e/web/STORY-051-emergency-wrong-person.spec.ts', [
    ["  await page.getByTestId('home-emergency').click();\n  await page.getByTestId(`ec-person-${a}`).click();\n", "  await page.getByTestId('home-emergency').click();\n  await expect(page.getByTestId('ec-title')).toBeVisible(); // STORY-133: straight to the card of the person Home shows\n", 3],
    ["  await page.getByTestId(`ec-person-${b}`).click();\n", '  await openCardOf(page, b);\n', 1],
    ["  await page.getByTestId(`ec-person-${a}`).click();\n", '  await openCardOf(page, a);\n', 1],
    ["import { expect, test", "import { openCardOf } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-057-report-screen.spec.ts', [
    // the page of a report with all its lines one under the other is Calm's now: asserted there, unchanged. Standard has the same facts in its top line and behind the three dots (STORY-133)
    ...["test('STORY-057 AC-6 \"Added by you on", "test('STORY-057 AC-6 a report with no date and no lab", "test('STORY-057 AC-6 labels and removed pages", "test('STORY-057 AC-6 the values line, five cases", "test('STORY-057 AC-6 no control that opens something"]
      .map((title) => near(title, "    await signInAs(page, 'owner');\n", "    await inCalm(db(), fam.owner.userId); // STORY-133\n    await signInAs(page, 'owner');\n")),
    // what a copy means is said when the copy is there, beside "Look in your browser's downloads." (point 29; compliance, 2 January 2027)
    ["    await expect(page.getByTestId('report-open-copy')).toHaveText('This saves a copy on this device. If others use it, delete the copy afterwards.');\n    expect(await open.getAttribute('aria-describedby')).toContain('report-open-copy');\n", "    await expect(page.getByTestId('report-open-copy')).toHaveCount(0);\n", 1],
    ["    await expect(page.getByTestId('report-open-started')).toHaveText(\"Look in your browser's downloads.\");\n", "    await expect(page.getByTestId('report-open-started')).toHaveText(\"Look in your browser's downloads.\");\n    await expect(page.getByTestId('report-open-copy')).toHaveText('This saves a copy on this device. If others use it, delete the copy afterwards.');\n", 1],
    ["    expect(Number(views[0]![0])).toBe(1);", "    expect(Number(views[0]![0]), 'the paper beside the values was read when the report opened, then the file was downloaded (STORY-133)').toBe(2);", 1],
    ["toBeGreaterThanOrEqual(look === 'calm' ? 64 : 48);", "toBeGreaterThanOrEqual(look === 'calm' ? 64 : least(vp.width));", 1],
    ["import { expect, test", "import { inCalm, least } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-058-person-bar-space.spec.ts', [
    ['  expect(await card.boundingBox()).toEqual(before);\n', "  const now = (await card.boundingBox())!; // a pressed button goes down by 1 px (STORY-133); it has not moved otherwise\n  for (const side of ['x', 'width', 'height'] as const) expect(Math.abs(now[side] - before[side]), side).toBeLessThan(0.01);\n  expect(Math.abs(now.y - before.y), 'y').toBeLessThanOrEqual(1.01);\n", 1],
    ['toHaveURL(/\\/emergency$/);', 'toHaveURL(/\\/emergency\\/[0-9a-f-]+$/); // the card of the person Home shows', 1],
  ]],
  ['e2e/web/STORY-058-whose-reports.spec.ts', [
    ["rows 56 px (Calm 72)", "rows 48 px for a finger (Calm 72)", 1], // a row of the menu of people (point 30)
    ["const minRow = look === 'calm' ? 72 : 56;", "const minRow = look === 'calm' ? 72 : least(vp.width); const min = look === 'calm' ? 48 : least(vp.width);", 1],
    ["      expect(close!.height).toBeGreaterThanOrEqual(48);\n      expect(close!.width).toBeGreaterThanOrEqual(48);\n", '      expect(close!.height).toBeGreaterThanOrEqual(min);\n      expect(close!.width).toBeGreaterThanOrEqual(min);\n', 1],
    ["toBeGreaterThanOrEqual(look === 'calm' ? 56 : 48);", "toBeGreaterThanOrEqual(look === 'calm' ? 56 : min);", 1],
    ["import { expect, test", "import { least } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  // the list of the family on a laptop says the role in place of nothing: only a person with a sign-in has one
  ['e2e/web/STORY-058-family-list.spec.ts', [
    ["      await expect(rows.first()).not.toContainText(/sign-in|No phone/);\n", '      await expect(rows.first()).toContainText(ROLE_WORD[role]);\n', 1],
    ["not.toContainText(/sign-in|No phone/);\n      }", 'toContainText(ROLE_WORD[other]);\n      }', 1],
    ["import { expect, test", "import { ROLE_WORD } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-064-add-managed-profile.spec.ts', [
    ["await expect(personRow(page, WHO.owner.name)).not.toContainText(/sign-in|No phone/);", 'await expect(personRow(page, WHO.owner.name)).toContainText(ROLE_WORD.owner);', 1],
    ["import { expect, test", "import { ROLE_WORD } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-067-accept-invite.spec.ts', [
    near("test('STORY-067 a pasted invite link on the sign-in screen", "    await page.getByTestId('invite-link-input').fill('hello');\n", "    await page.getByTestId('signin-use-invite').click(); // the field opens from its button (STORY-133)\n    await page.getByTestId('invite-link-input').fill('hello');\n"),
  ]],
  ['e2e/web/STORY-071-activity-log.spec.ts', [
    // the notice at the top says it to the eye; the page's own words are for a screen reader (point 31)
    ["    await expect(page.getByText('Activity is available when online')).toBeVisible();\n    await expect(entries(page)).toHaveCount(0);\n", "    await expect(page.getByRole('status').filter({ hasText: 'Activity is available when online' })).toHaveCount(1);\n    await expect(page.getByTestId('activity-retry')).toBeVisible();\n    await expect(entries(page)).toHaveCount(0);\n    await expect(page.getByTestId('offline-banner')).toBeVisible();\n", 1],
  ]],
  ['e2e/web/STORY-071-activity-reports.spec.ts', [
    ["toHaveText('Lab report, 14 Mar 2026');", "toHaveText('Lab report');\n      await expect(page.getByTestId('report-person')).toContainText('14 Mar 2026'); // beside the title (STORY-133)", 1],
    ["await expect(entries(page).nth(1).locator('a, button')).toBeFocused();", "// the paper stands beside the values, so the report was opened: that is the newest entry now, and the row that was pressed is one lower (STORY-133)\n      await expect(entries(page)).toHaveCount(4);\n      await expect(entries(page).nth(2).locator('a, button')).toBeFocused();", 1],
  ]],
  ['e2e/web/STORY-085-google-signin.spec.ts', [
    ["await expect(page.getByTestId('home-title')).toHaveText('Home');", "await expect(page.getByTestId('home-title')).toHaveAccessibleName(/^Showing: /); // the person Home shows is its title (STORY-133)", 1],
  ]],
  ['e2e/web/STORY-088-delete-owner-calm.spec.ts', [
    ["    await page.getByTestId(`family-person-${nani}`).click();\n", "    await page.getByTestId(`family-person-${nani}`).click();\n    if (look === 'standard') await page.getByTestId('family-open-person').click(); // the person stands beside the list; \"More\" opens their page (STORY-133)\n", 1],
  ]],
  ['e2e/web/STORY-090-disclaimer-onboarding.spec.ts', [
    ["  expect(await footer.locator('a, button').count()).toBe(0);\n", "  await expect(footer.locator('a, button')).toHaveText(['Read more']); // the one way in it goes to the whole text (STORY-133)\n", 1],
    ['it holds the disclaimer and no link (web)', 'it holds the short disclaimer and one way to the whole text (web)', 1],
  ]],
  ['e2e/web/STORY-072-calm-mode-setup.spec.ts', [
    ["expect(h, 'Continue is 48 px (Standard), not 64 (Calm)').toBeGreaterThanOrEqual(48);", "expect(h, 'Continue is at least 36 px for a mouse (Standard), not 64 (Calm)').toBeGreaterThanOrEqual(least(page.viewportSize()!.width));", 1],
    // Standard has the choice in Settings itself; it works at once and leaves the person there
    ["    await page.getByTestId('settings-look').click();\n    await expect(page.getByTestId('look-choice-standard')).toBeChecked();\n    await page.getByTestId('look-choice-calm').check();\n    await page.getByTestId('look-submit').click();\n    await expect(page.getByTestId('home-title')).toBeVisible();\n    expect(await pageMode(page)).toBe('calm');", "    await expect(page.getByTestId('look-choice-standard')).toBeChecked();\n    await page.getByTestId('look-choice-calm').click();\n    await expect.poll(() => pageMode(page)).toBe('calm');\n    await expect(page.getByTestId('settings-look')).toBeVisible();", 1],
    ["import { expect, test", "import { least } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-091-privacy-policy.spec.ts', [
    ["page.getByRole('link', { name: /how your data is used/i })", "page.getByRole('link', { name: 'Privacy', exact: true })", 1],
  ]],
  ['e2e/web/STORY-092-parental-consent.spec.ts', [
    ['await waitingRow(owner, KID).click();', 'await openApproval(owner);', 1],
    ['await waitingRow(page, KID).click();', 'await openApproval(page);', 4],
    ["await waitingRow(owner, 'Waiting Kid').click();", 'await openApproval(owner);', 1],
    ["    await tabTo(page, (await page.locator('[data-testid^=\"family-approve-\"]').first().getAttribute('data-testid'))!);\n", '    await tabTo(page, await chooseWaitingByKeys(page, tabTo));\n', 1],
    ["import { expect, test", "import { chooseWaitingByKeys, openApproval } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-093-home-smoke.spec.ts', [
    ['the page heading is "Home" and the tab names the page and the app', 'the page heading says whose results these are, and the tab names the page and the app', 1],
    ["      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Home');\n      await expect(page.getByTestId('home-title')).toHaveText('Home');\n", "      await expect(page.getByRole('heading', { level: 1 })).toHaveAccessibleName(/^Showing: .+ \\(you\\)$/); // STORY-133\n", 1],
    ['has a main landmark with no tagline and no console errors', 'has a main landmark that ends with what the app is not, no tagline and no console errors', 1],
    ["      expect(text).toContain('Home');\n", "      expect(text).toContain('Not a medical device. Numbers can be wrong. Always consult a doctor.');\n", 1],
    block("  test('STORY-093 en-XA shows accented text that is longer", "  test('STORY-093 en-XA leaves no hard-coded English word", `  test('STORY-093 en-XA shows accented text that is longer than the English text', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('home-title')).toBeVisible();
    const footer = (await page.getByTestId('disclaimer-footer').innerText()).trim();
    expect(footer).toMatch(/[\\u00C0-\\u024F]/);
    expect(footer).not.toContain('{{');
    expect(footer.length).toBeGreaterThanOrEqual(Math.ceil('Not a medical device. Numbers can be wrong. Always consult a doctor. Read more'.length * 1.25));
  });

`),
  ]],
  ['e2e/web/STORY-100-slice3-a11y-matrix.spec.ts', [
    ["        await page.locator('[data-testid^=\"family-approve-\"]').first().click();\n", '        await openApproval(page);\n', 1],
    ["import { expect, test", "import { openApproval } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  // the title only: it draws the shell without a window, as on a phone; a laptop has the button that folds the sidebar, and the account (STORY-121)
  ['apps/web/test/STORY-073.calm-shell.test.tsx', [
    ['STORY-073 AC1 no fourth tab, no More, no drawer, no menu button, no floating button', 'STORY-073 AC1 on a phone: no fourth tab, no More, no drawer, no menu button, no floating button', 1],
    // the short words, and the way to the whole text (compliance, 1 January 2027, part 1)
    ["expect(text(byId(html, 'disclaimer-footer'))).toBe(createI18n({ locale: 'en-IN' }).t('disclaimer.footer'));", "const { t } = createI18n({ locale: 'en-IN' });\n    expect(text(byId(html, 'disclaimer-footer'))).toBe(`${t('look.disclaimer')} ${t('look.readMore')}`);", 1],
  ]],
  ['apps/web/test/STORY-090.disclaimer-footer.test.tsx', [
    ['STORY-090 AC3 Calm Mode and Doctor Mode draw the same words with their own class', 'STORY-090 AC3 Doctor Mode draws the same words with its own class; Calm the short ones of the look, with the way to the whole text', 1],
    ["    expect(decode(calm.replace(/<[^>]+>/g, ''))).toBe(wording); expect(decode(doctor", "    expect(decode(calm.replace(/<[^>]+>/g, ''))).toBe('Not a medical device. Numbers can be wrong. Always consult a doctor. Read more'); expect(calm).toContain('href=\"/settings/about\"'); expect(decode(doctor", 1],
  ]],
  ['e2e/web/STORY-073-standard-tab-bar.spec.ts', [
    ["toEqual(['Home', 'Reports', 'Trends', 'More']);", "toEqual(width < LAPTOP ? ['Home', 'Reports', 'Add', 'Trends', 'Family'] : ['Home', 'Reports', 'Trends', 'Family', 'Activity']); // STORY-133: the bar of a phone, the sidebar", 1],
    ['toBeGreaterThanOrEqual(56);', 'toBeGreaterThanOrEqual(least(width, 56));', 1],
    ["      const items = await page.locator('.appnav-item')", "      await expect(page.getByTestId('nav-activity')).toHaveCount(width < LAPTOP ? 0 : 1); // the bar has become the sidebar\n      const items = await page.locator('.appnav-item')", 1],
    [').toBe(width < 20 * 16 * (size / 100) ? 2 : 1);', ').toBe(1); // the words stop growing at 17 px, so the five stand in one row at every text size', 1],
    ["import { expect, test", "import { LAPTOP, least } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-073-new-screen-top.spec.ts', [
    near("test('STORY-073 Back returns to the last place on Trends", "T(page, 'trend-legend-1')", "T(page, 'trend-results')"), // one test is the list of its results (STORY-133)
  ]],
  ['e2e/web/STORY-073-design-153.dev.spec.ts', [
    ["      await expect(page.getByTestId('ec-whose-title')).toBeVisible();\n", "      const title = calm ? 'ec-whose-title' : 'ec-page-title'; // STORY-133: in Standard the card opens at once\n      await expect(page.getByTestId(title)).toBeVisible();\n", 1],
    ["split(page, '[data-testid=\"ec-whose-title\"]')", 'split(page, `[data-testid="${title}"]`)', 1],
    // Standard has rows: a name has one weight, and no word of it is split
    ["    await expect(page.locator('.report-value-head strong').first()).toBeVisible();\n", "    if (!calm) { await expect(page.getByTestId('report-values')).toBeVisible(); for (const t of [100, 200, 100]) { await text(page, t); await expect.poll(() => split(page, '[data-testid^=\"report-value-name-\"]'), { message: `${t}%` }).toEqual([]); } return; }\n    await expect(page.locator('.report-value-head strong').first()).toBeVisible();\n", 1],
    ["    await expect(page.locator('.summary-name').first()).toBeVisible();\n", "    if (!calm) { await expect(page.locator('[data-testid^=\"summary-name-\"]').first()).toBeVisible(); for (const width of [768, 360, 320]) for (const t of [100, 200, 100]) { await page.setViewportSize({ width, height: 800 }); await text(page, t); await expect.poll(() => split(page, '[data-testid^=\"summary-name-\"]'), { message: `${width} ${t}%` }).toEqual([]); } return; }\n    await expect(page.locator('.summary-name').first()).toBeVisible();\n", 1],
  ]],
  ['e2e/web/STORY-073-marker-names.dev.spec.ts', [
    ["await everyName(page, '.trends-row-name', 'Trends list');", "await everyName(page, calm ? '.trends-row-name' : '.look-cell__name', 'Trends list'); // STORY-133", 1],
    ["await whole(page, '.report-values-section', 'report value cards');\n    await everyName(page, '.report-value-head strong', 'report value cards');", "await whole(page, calm ? '.report-values-section' : '[data-testid=\"report-values\"]', 'report value cards');\n    await everyName(page, calm ? '.report-value-head strong' : '[data-testid^=\"report-value-name-\"]', 'report value cards');", 1],
  ]],
  ['e2e/web/STORY-073-card-names.spec.ts', [
    ["for (const look of ['standard', 'calm'] as const) {", "for (const look of ['calm'] as const) { // STORY-133: the cards are Calm's; the names in the rows of Standard are in STORY-073-design-153", 1],
    ["      // 16 px is one rem at 100% text. Calm: never below the Calm body size (22 px). Standard: type.title, 16 px (tokens.md 5.2)\n      if (look === 'calm') expect(out.size).toBeGreaterThanOrEqual(22 / 16);\n      else expect(out.size).toBeCloseTo(16 / 16, 3);\n", '      // 16 px is one rem at 100% text: never below the Calm body size (22 px)\n      expect(out.size).toBeGreaterThanOrEqual(22 / 16);\n', 1],
  ]],
  // the colours: four themes, each light and dark (docs/design/look/components.md section 2). The ground is the same in all four, so what tells a theme is its accent
  ['e2e/web/support/layout-c.ts', [
    block("  { palette: 'cool', mode: 'light'", '] as const;\nexport type Set4', `  { palette: 'green', mode: 'light', surface: 'rgb(244, 246, 246)', onSurface: 'rgb(18, 23, 22)', primary: 'rgb(18, 23, 22)', accent: 'rgb(27, 74, 62)' },
  { palette: 'green', mode: 'dark', surface: 'rgb(14, 18, 17)', onSurface: 'rgb(237, 241, 239)', primary: 'rgb(237, 241, 239)', accent: 'rgb(39, 90, 75)' },
  { palette: 'wine', mode: 'light', surface: 'rgb(244, 246, 246)', onSurface: 'rgb(18, 23, 22)', primary: 'rgb(18, 23, 22)', accent: 'rgb(101, 42, 54)' },
  { palette: 'wine', mode: 'dark', surface: 'rgb(14, 18, 17)', onSurface: 'rgb(237, 241, 239)', primary: 'rgb(237, 241, 239)', accent: 'rgb(121, 54, 67)' },
] as const;
/** All eight: only the accent differs from the four above. */
export const ALL_SETS = [
  ...SETS,
  { ...SETS[0], palette: 'blue', accent: 'rgb(27, 68, 98)' }, { ...SETS[1], palette: 'blue', accent: 'rgb(38, 83, 118)' },
  { ...SETS[0], palette: 'graphite', accent: 'rgb(59, 66, 65)' }, { ...SETS[1], palette: 'graphite', accent: 'rgb(73, 81, 80)' },
`),
    ['Colour values are copied from docs/design/tokens.md 2.1 on purpose', 'Colour values are copied from docs/design/look/components.md section 2 on purpose', 1],
  ]],
  ['e2e/web/STORY-101-withdraw-dialog-focus.dev.spec.ts', [
    near("test('STORY-101 AC9 a line over the buttons", 'height: 640,', 'height: 480,'), // the words of Standard are 15 px now, so they all fit in 640 (STORY-129)
  ]],
  ['e2e/web/STORY-102-first-paint.spec.ts', [
    ["for (const palette of ['cool', 'warm'] as const)", "for (const palette of ['green', 'wine'] as const)", 1],
  ]],
  ['e2e/web/STORY-102-appearance.spec.ts', [
    ["  await page.getByTestId('settings-look').click();\n  await expect(page.locator('input[name=\"palette\"][value=\"cool\"]')).toBeVisible();\n", "  const row = page.getByTestId('settings-look'); const green = page.locator('input[name=\"palette\"][value=\"green\"]');\n  await expect(row.or(green).first()).toBeVisible(); // Standard has the choices in Settings itself (STORY-133)\n  if (await row.isVisible()) await row.click();\n  await expect(green).toBeVisible();\n", 1],
    ["'--color-surface'", "'--color-accent'", 14],
    ['.surface)', '.accent)', 14],
    ["'warm'", "'wine'", 9],
    ["'cool'", "'green'", 3],
    ["await expect(page.getByTestId('look-submit')).toBeFocused();", "await expect(page.getByTestId(look === 'calm' ? 'look-submit' : 'look-choice-standard')).toBeFocused(); // Standard has no Save: the next group follows", 1],
  ]],
  ['e2e/web/STORY-103-palettes.spec.ts', [
    ["  for (const s of SETS) {\n    await useSet(page, s);\n    expect([await colourVar(page, '--color-surface'), await colourVar(page, '--color-on-surface'), await colourVar(page, '--color-primary')], `${s.palette} ${s.mode}`).toEqual([s.surface, s.onSurface, s.primary]);", "  for (const s of ALL_SETS) {\n    await useSet(page, s);\n    expect([await colourVar(page, '--color-surface'), await colourVar(page, '--color-on-surface'), await colourVar(page, '--color-primary'), await colourVar(page, '--color-accent')], `${s.palette} ${s.mode}`).toEqual([s.surface, s.onSurface, s.primary, s.accent]);", 1],
    ['import { SETS, colourVar, useSet }', 'import { ALL_SETS, SETS, colourVar, useSet }', 1],
    ["test('STORY-103 AC8 system font, only weights 400 500 700, tabular lab values, and no font file or font host (web)'", "test('STORY-103 AC8 STORY-132 the two fonts of the app from our own origin, only weights 400 and 500, tabular lab values, and no font host (web)'", 1],
    ["['400', '500', '700'].includes(w)", "['400', '500'].includes(w)", 1],
    [").toBe('system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif');", ").toBe('Instrument Sans, system-ui, sans-serif');", 1],
    ["  expect(urls.filter((u) => /\\.(woff2?|ttf|otf)(\\?|$)|fonts\\.(googleapis|gstatic)\\.com/i.test(u))).toEqual([]);", "  const fonts = [...new Set(urls.filter((u) => /\\.(woff2?|ttf|otf)(\\?|$)|fonts\\.(googleapis|gstatic)\\.com/i.test(u)))];\n  expect(fonts.length, 'the text font and the display font').toBe(2);\n  expect(fonts.filter((u) => new URL(u).origin !== new URL(page.url()).origin)).toEqual([]);", 1],
    ["printing with a warm, dark choice", 'printing with a wine, dark choice', 1],
    ["{ palette: 'warm', mode: 'dark' }", "{ palette: 'wine', mode: 'dark' }", 1],
  ]],
  ['e2e/web/STORY-104-layout-parts.spec.ts', [
    // the grouped block of rows is Calm's now
    near("test('STORY-104 AC3 AC4 a Settings row", "  await seedFamily(db(), ['caregiver']);\n", "  const f = await seedFamily(db(), ['caregiver']);\n  await inCalm(db(), f.owner.userId); // STORY-133: Standard has lines without a block\n"),
    near("test('STORY-104 AC7 keyboard focus on a row", "    await page.getByTestId('settings-look').focus();\n", "    await page.getByTestId('settings-about').focus();\n"),
    near("test('STORY-104 AC7 keyboard focus on a row", "expect(page.getByTestId('settings-look')).toBeFocused();\n    const ring = await page.getByTestId('settings-look')", "expect(page.getByTestId('settings-about')).toBeFocused();\n    const ring = await page.getByTestId('settings-about')"),
    ["import { expect, test", "import { inCalm } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-106-pills-tabs.spec.ts', [
    ["the selected tab has its own pill and weight, and Trends", 'the selected tab has its own weight (and in Calm its pill), and Trends', 1],
    ["      expect(on[0]!.weight).toBe('700');\n      expect(on[0]!.pill).toContain(await colourVar(page, '--color-primary-container'));\n", "      expect(on[0]!.weight).toBe(look === 'calm' ? '700' : '500');\n      if (look === 'calm') expect(on[0]!.pill).toContain(await colourVar(page, '--color-chip')); else expect(on[0]!.pill).toEqual([]); // STORY-133\n", 1],
  ]],
  ['e2e/web/STORY-107-value-rows.spec.ts', [
    near("test('STORY-107 AC7 TR-1", 'await trends(page);', "await trends(page, 'calm'); // Standard has a grid of tests with a small chart each (STORY-133)"),
    ["test('STORY-107 AC7 TR-1: every test row", "test('STORY-107 AC7 TR-1 Calm: every test row", 1],
    ["test('STORY-107 AC8 TR-2: the latest value", `for (const width of [1280, 390] as const) {
  test(\`STORY-107 AC7 TR-1 Standard at \${width}: no range in numbers on a row; it is spoken, its limits are lines, and it stands on the page of the test (web)\`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const codes = await trends(page);
    expect(codes.length).toBeGreaterThan(1);
    const band = await colourVar(page, '--color-band');
    for (const code of codes) {
      const latest = mainPoints(code).at(-1)!;
      const row = page.getByTestId(\`trends-row-\${code}\`);
      await expect(row).toContainText(WORD[latest.status]);
      if (latest.unverified) await expect(row).toContainText('Unverified');
      await expect(page.getByTestId(\`trends-row-range-\${code}\`)).toHaveCount(0);
      await expect(row).not.toContainText(/report range/i);
      if (latest.status === 'no_range') { await expect(row).toHaveAccessibleName(/No range on report/); continue; }
      await expect(row).toHaveAccessibleName(/Report range .*\\d/);
      const limits = await row.locator('.look-chart__limit').evaluateAll((els) => els.map((e) => getComputedStyle(e).stroke));
      expect(limits.length, code).toBeGreaterThan(0);
      expect([...new Set(limits)], code).toEqual([band]);
    }
    await expect(page.getByTestId('trends-row-LDL_C')).toHaveAccessibleName(/Report range under 100 mg\\/dL/);
    await page.getByTestId('trends-row-LDL_C').click(); // the page of the test itself: openTest goes on to the chart of several
    await expect(page.getByTestId('trend-latest-status')).toContainText('under 100');
    const of = (date: string) => page.getByTestId(\`trend-result-\${mainPoints('LDL_C').find((p) => p.date === date)!.id}\`);
    await expect(of('2022-06-15')).toContainText('under 130');
    await expect(of('2023-06-15')).toBeVisible();
    await expect(of('2023-06-15')).not.toContainText('under');
  });
}

test('STORY-107 AC8 TR-2: the latest value`, 1],
    ["import { SETS, expectNothingCut,", "import { SETS, colourVar, expectNothingCut,", 1],
    ['.toBe(34);', '.toBe(56);', 1],
    ['parseFloat(getComputedStyle(x).borderTopLeftRadius) === 16)', 'parseFloat(getComputedStyle(x).borderTopLeftRadius) >= 10)', 1],
    [".toBe('2px');", ".toBe(look === 'standard' && width >= 768 ? '1px' : '2px');", 1],
  ]],
  ['e2e/web/STORY-107-review-frame.dev.spec.ts', [
    ['report table at ${width}: each status pill is one line', 'report at ${width}: each status is one line', 1],
    ["page.locator('.report-value-table .range-status')", "page.locator('[data-testid^=\"report-value-status-\"]')", 1],
  ]],
  ['e2e/web/STORY-107-trends-wide.dev.spec.ts', [
    ["await expect(page.getByTestId('trends-row-range-LDL_C')).toBeVisible();\n    const rows = await page.locator('.trends-row')", "await expect(page.getByTestId('trends-row-status-LDL_C')).toBeVisible(); // Standard has a grid of tests, each with its sign and word (STORY-133)\n    const rows = await page.locator('.trends-row, .look-cell')", 1],
    ["row.querySelectorAll('.range-status, .range-chip')", "row.querySelectorAll('.range-status, .range-chip, .look-cell__state')", 1],
  ]],
  // the Saved page of Standard: the button says how many wait (point 19)
  ['e2e/web/STORY-108-values-to-database.spec.ts', [
    ["  if (DEVICE_AUTO) await expect(page.getByTestId('upload-values-read')).toHaveText(word('upload.values.read_other', { count: e.values.length }));\n  else { await expect(page.getByTestId('upload-values-waiting')).toHaveText(word('upload.values.allWait_other', { count: e.values.length })); await expect(page.getByTestId('upload-values-read')).toHaveCount(0); }\n", "  for (const id of ['upload-values-read', 'upload-values-waiting']) await expect(page.getByTestId(id)).toHaveCount(0);\n  if (!DEVICE_AUTO) await expect(page.getByTestId('upload-check-values')).toHaveText(`Check ${e.values.length} values`);\n", 1],
    ["toHaveText(word('upload.values.allInTrends_other'));", "toHaveText(word('upload.values.allInTrends_other', { count: accepted.length }));", 1],
    ["    await expect(page.getByTestId('upload-values-trends')).toContainText('in Trends');\n    await expect(page.getByTestId('upload-values-waiting')).toContainText('waiting to be checked');\n", "    await expect(page.getByTestId('upload-values-trends')).toHaveText(word(`upload.values.someInTrends_${accepted.length === 1 ? 'one' : 'other'}`, { count: accepted.length }));\n    const wait = rows.length - accepted.length; await expect(page.getByTestId('upload-check-values')).toHaveText(`Check ${wait} ${wait === 1 ? 'value' : 'values'}`);\n", 1],
    ["  await expect(page.getByTestId('upload-values-waiting')).toHaveText(word('upload.values.allWait_other', { count: e.values.length }));\n  await expect(page.getByTestId('upload-values-read')).toHaveCount(0);\n", "  await expect(page.getByTestId('upload-check-values')).toHaveText(`Check ${e.values.length} values`);\n  await expect(page.getByTestId('upload-values-read')).toHaveCount(0);\n", 1],
  ]],
  ['e2e/web/STORY-108-server-off.spec.ts', [
    ["await expect(page.getByTestId('upload-values-waiting')).toHaveText(word('upload.values.allWait_other', { count: rows.length }));", "await expect(page.getByTestId('upload-check-values')).toHaveText(`Check ${rows.length} values`);", 1],
    ["import { FX, fxFolder, reviewOf, save, seedWorld, word } from", "import { FX, fxFolder, reviewOf, save, seedWorld } from", 1], // no longer used
    // the report in Standard (point 32)
    ["  await expect(page.getByTestId('report-values-line')).toHaveText(word('reports.report.valuesRead_other', { count: rows.length }));\n", "  await expect(page.getByTestId('report-check')).toHaveText(`${rows.length} values to check`);\n  await expect(page.locator('main')).not.toContainText(/\\b(is|are) in Trends|values? in Trends, unverified/);\n", 1],
  ]],
  ['e2e/web/STORY-108-save-values.spec.ts', [
    ["  await expect(T(page, 'report-values-line')).toContainText(String(accepted.length));\n", "  const waits = rows.length - accepted.length; await expect(T(page, 'report-check')).toHaveText(`${waits} ${waits === 1 ? 'value' : 'values'} to check`); // the rows say which are in Trends (point 32)\n", 1],
    ["  await expect(T(page, 'upload-values-read')).toHaveText(`The app read ${rows.length} values from this report.`);\n  await expect(T(page, 'upload-values-trends')).toContainText(`${accepted} of them`);\n  await expect(T(page, 'upload-values-waiting')).toContainText(`${waiting} value`);\n", "  await expect(T(page, 'upload-values-read')).toHaveCount(0);\n  await expect(T(page, 'upload-values-trends')).toContainText(`${accepted} value`);\n  await expect(T(page, 'upload-check-values')).toHaveText(`Check ${waiting} ${waiting === 1 ? 'value' : 'values'}`);\n", 1],
    ["  await expect(T(page, 'upload-values-waiting')).toContainText(`${CBC.length} value`);\n", "  await expect(T(page, 'upload-check-values')).toHaveText(`Check ${CBC.length} values`);\n", 1],
    ["toHaveText(waiting === 1 ? 'Check it' : 'Check them');", "toHaveText(`Check ${waiting} ${waiting === 1 ? 'value' : 'values'}`);", 1],
    ["    await T(page, 'trend-list-toggle-1').click();\n    await expect(T(page, `trend-row-${row.id}`)).toContainText(row.value);\n", "    await expect.poll(async () => ((await T(page, `trend-result-${row.id}`).textContent()) ?? '').replaceAll(',', '')).toContain(row.value); // one test is the list of its results, a long number grouped for reading (STORY-133)\n", 1],
    ["await expect(T(page, `report-value-unverified-${sure.id}`)).toHaveText('Unverified');", "await expect(T(page, `report-value-${sure.id}`)).toContainText('Unverified');", 1],
    ["await expect(T(page, `trend-row-${sure.id}`)).toContainText('Unverified');", "await expect(T(page, `trend-result-${sure.id}`)).toContainText('Unverified');", 1],
    ["await expect(T(page, `trend-row-${wait.id}`)).not.toContainText('Unverified');", "await expect(T(page, `trend-result-${wait.id}`)).not.toContainText('Unverified');", 1],
  ]],
  ['e2e/web/STORY-117-auto-accept.spec.ts', [
    ["    await expect(T(page, 'upload-values-waiting')).toContainText('1 value');\n", "    await expect(T(page, look === 'calm' ? 'upload-values-waiting' : 'upload-check-values')).toContainText('1 value');\n", 1],
    // one test in Standard is the list of its results; a value is corrected in its report
    block("    await openTest(page, 'HGB');\n    await expect(point(page, sure!.id)).toHaveAttribute('aria-label', /, 13", '    await expectNoAxeViolations(page, `chart ${look} ${width}`);', `    if (look === 'calm') {
      await openTest(page, 'HGB');
      await expect(point(page, sure!.id)).toHaveAttribute('aria-label', /, 13\\.2 .*, unverified$/);
      await expect(point(page, doubt!.id)).toHaveCount(0);
      await expect(T(page, 'trend-latest-status')).toContainText('Unverified');
      await T(page, 'trend-list-toggle-1').click();
      await expect(T(page, \`trend-row-\${sure!.id}\`)).toContainText('Unverified');
    } else {
      await T(page, 'trends-row-HGB').click();
      await expect(T(page, \`trend-result-\${sure!.id}\`)).toContainText('13.2');
      await expect(T(page, \`trend-result-\${sure!.id}\`)).toContainText('Unverified');
      await expect(T(page, \`trend-result-\${doubt!.id}\`)).toHaveCount(0);
      await expect(T(page, 'trend-latest-status')).toContainText('Unverified');
    }
`),
    ["    await page.goto('/trends');\n    await expectTabState(page, 'content');\n    await openTest(page, 'HGB');\n    await openDetails(page, sure!.id);\n    await T(page, `trend-change-${sure!.id}`).click();\n", "    if (look === 'calm') {\n      await page.goto('/trends');\n      await expectTabState(page, 'content');\n      await openTest(page, 'HGB');\n      await openDetails(page, sure!.id);\n      await T(page, `trend-change-${sure!.id}`).click();\n    } else {\n      await page.goto(`/reports/${sure!.documentId}`);\n      await (await correctButton(page, sure!.id)).click();\n    }\n", 1],
    ["    await expect(point(page, sure!.id)).toHaveAttribute('aria-label', /, 12\\.4 .*, corrected$/);\n    await expect(point(page, sure!.id)).not.toHaveAttribute('aria-label', /unverified/);\n", "    if (look === 'calm') {\n      await expect(point(page, sure!.id)).toHaveAttribute('aria-label', /, 12\\.4 .*, corrected$/);\n      await expect(point(page, sure!.id)).not.toHaveAttribute('aria-label', /unverified/);\n    } else {\n      await page.goto('/trends');\n      await T(page, 'trends-row-HGB').click();\n      await expect(T(page, `trend-result-${sure!.id}`)).toContainText('12.4');\n      await expect(T(page, `trend-result-${sure!.id}`)).toContainText('Corrected');\n      await expect(T(page, `trend-result-${sure!.id}`)).not.toContainText('Unverified');\n    }\n", 1],
    ["import { expect, test", "import { correctButton } from './support/new-look.ts';\nimport { expect, test", 1],
  ]],
  ['e2e/web/STORY-073-calm-shell.spec.ts', [
    ["toHaveText(DISCLAIMER_FOOTER);", "toHaveText('Not a medical device. Numbers can be wrong. Always consult a doctor. Read more'); // the short words, and the way to the whole text (compliance, 1 January 2027)", 1],
    block("import { readFileSync } from 'node:fs';\nimport { resolve } from 'node:path';\n\n// the disclaimer wording comes", 'import { db, expectNoAxeViolations, requireEnv }', ''), // the long text is read nowhere in this file any more
  ]],
  ['e2e/web/STORY-120-home-still.spec.ts', [
    ["on the wide Standard page \"Values to check\" stands beside the summary", 'on the wide Standard page "Values to check" stands left of it in the same line (STORY-133)', 1],
    ["if (look === 'standard' && width === 1280) expect((await T(page, 'review-card').boundingBox())!.x).toBeGreaterThanOrEqual(summary.x + summary.width);", "if (look === 'standard' && width === 1280) { const check = (await T(page, 'review-card').boundingBox())!; expect(check.x + check.width).toBeLessThanOrEqual(before!.x); expect(check.y + check.height).toBeLessThanOrEqual(summary.y); }", 1],
    // Standard: "Values to check" has its own read and stands in the top line, where nothing moves for it; "Add" is always in the bar of a phone
    ["    await expect(T(page, 'review-card')).toBeHidden();\n    await expect(T(page, 'add-report')).toBeHidden();\n", "    if (look === 'calm') { await expect(T(page, 'review-card')).toBeHidden(); await expect(T(page, 'add-report')).toBeHidden(); }\n", 1],
    ["\n    await expect(T(page, 'add-report')).toBeHidden();\n", "\n    if (look === 'calm' || width === 1280) await expect(T(page, 'add-report')).toBeHidden();\n", 1],
  ]],
  // Calm has one button that says how many: "Check 1 value" (OD-068, docs/design/look 20-calm-home)
  ['apps/web/test/STORY-120.OD-046-home-card.test.tsx', [
    ["count: count ? String(count.children[0]) : null };", "count: count ? String(count.children[0]).replace('review.card.checkCount', 'review.card.count') : null }; // Calm says the count on its one button (STORY-133)", 1],
  ]],
  ['e2e/web/STORY-028-calm-home-reread.spec.ts', [
    ["toHaveText('1 value to check');", "toHaveText(look === 'calm' ? 'Check 1 value' : '1 value to check');", 2],
  ]],
  ['e2e/web/STORY-120-home-check-card.spec.ts', [
    near("for (const [look, width] of [['standard', 360]", "toHaveText('1 value to check');", "toHaveText(look === 'calm' ? 'Check 1 value' : '1 value to check');"),
    near("expect(refused).toBeGreaterThan(0);", "toHaveText('1 value to check');", "toHaveText(look === 'calm' ? 'Check 1 value' : '1 value to check');"),
    ["    expect(emergency.y + emergency.height).toBeLessThanOrEqual(card.y);\n    expect(card.y + card.height).toBeLessThanOrEqual(summary.y);\n    expect(await readsBefore(page, 'home-emergency', 'review-card')).toBe(true);\n", "    // from 768 px in Standard it stands in the top line, left of \"Emergency card\" (STORY-133)\n    const line = look === 'standard' && width === 768;\n    if (!line) expect(emergency.y + emergency.height).toBeLessThanOrEqual(card.y);\n    expect(card.y + card.height).toBeLessThanOrEqual(summary.y);\n    expect(await readsBefore(page, 'home-emergency', 'review-card')).toBe(!line);\n", 1],
    ['the card is beside the results and level with them, and neither the results', 'the card is in the top line, left of "Emergency card", and neither the results', 1],
    ['  expect(card.x).toBeGreaterThanOrEqual(summary.x + summary.width);\n  expect(Math.abs(card.y - summary.y)).toBeLessThanOrEqual(1);\n', '  expect(card.x + card.width).toBeLessThanOrEqual(emergency.x);\n  expect(card.y + card.height).toBeLessThanOrEqual(summary.y);\n', 1],
  ]],
  ['e2e/web/STORY-120-person-room.spec.ts', [
    ["    expect((await button.boundingBox())!.height).toBe(room.height);\n", "    if (look === 'calm') expect((await button.boundingBox())!.height).toBe(room.height); // in Standard the name is the title, and a long one takes a second line; the card beside it stays\n", 1],
  ]],
  // ---- The shared parts (feat/look-shared): PageTop, Notice, line row, Button, SectionHeading. Point 24 above. ----
  ['e2e/web/STORY-128-laptop-sizes.spec.ts', [
    ['[data-testid=add-report]\')).toBe(36);', '[data-testid=add-report]\')).toBe(40);', 1],
    ['buttons 36 and 40', 'buttons 40', 1],
  ]],
  // ---- end of the shared parts ----
];

const out = [];
const fail = (why) => { process.stderr.write(`${why}; nothing written\n`); process.exit(1); };
// each file is read from the disk once, so a second entry for it would undo the first
const twice = PLAN.map(([f]) => f).filter((f, i, all) => all.indexOf(f) !== i); if (twice.length) fail(`${twice} is listed twice`);
const count = (text, part) => text.split(part).length - 1;
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  const before = readFileSync(path, 'utf8');
  let text = before;
  // a file is done when the new text of its first change is there and the old one is not
  const first = subs[0];
  const done = Array.isArray(first) ? (!before.includes(first[0]) || first[1].includes(first[0])) && before.includes(first[1]) : first.after ? before.includes(first.after) && before.slice(before.indexOf(first.after)).includes(first.b) : !before.includes(first.start) && before.includes(first.text);
  if (done) { out.push([path, null, file]); continue; }
  for (const s of subs) {
    if (Array.isArray(s)) {
      const [a, b, n] = s;
      if (count(text, a) !== n) fail(`${file}: expected "${a}" ${n} times, found it ${count(text, a)} times`);
      text = text.split(a).join(b);
    } else if (s.after) {
      const i = text.indexOf(s.after);
      const j = text.indexOf(s.a, i);
      if (i < 0 || j < 0 || count(text, s.after) !== 1) fail(`${file}: after "${s.after}" there is no "${s.a}", or the first is not there once`);
      text = text.slice(0, j) + s.b + text.slice(j + s.a.length);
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
