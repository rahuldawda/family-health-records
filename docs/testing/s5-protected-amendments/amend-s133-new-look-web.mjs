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
