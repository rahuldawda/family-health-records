#!/usr/bin/env node
// Amendment for STORY-132: the new look (owner, 1 Jan 2027; docs/design/look/components.md). Left unapplied; the team lead applies it with the code of STORY-132, AFTER amend-s129-regular-sizes and amend-s130-range-bar.
// CHANGED ASSERTIONS, so the qa-lead has to agree. What changes, and where it is checked now:
//   1. The cards of Standard Home are a list. The tests of the card run on Calm Home, which still draws it; the list is in apps/mobile/test/STORY-132.look.test.tsx,
//      and its states (loading, error, offline, empty, waiting, source deleted) and what TalkBack is told are in STORY-132.home-states.test.tsx.
//   2. Four colours (Green, Wine, Blue, Graphite) in place of Cool and Warm; a stored Cool or Warm reads as Green. Every pair keeps 4.5 to 1 (words) and 3 to 1 (lines). Status containers ask 4.5 instead of 8.5, and only High and Low
//      have a colour, so only those two are told apart by sight of colour; the others are words without one. Calm has the same marks (OD-068, STORY-132.calm-look), so the pill with an icon is only Doctor Mode's now.
//   3. Buttons, rows and groups of Standard: no outlines, no boxes, the title 24 on 28. Calm keeps its own, and the tests of its shapes now run in Calm.
//   4. "More" and the floating "Add a report" are gone from Standard: "Add" and "Family" are in the bottom bar, Settings and Activity behind the name on Home.
//   5. What a person sees is shorter in some places; what TalkBack says is not: "Showing: <name>", "2 results", "Edit card" are still spoken.
//   6. The emergency card: the blood group is drawn large in the card, its letters never get smaller when the text gets larger (STORY-132.look), and the date stands at the end, or at the top of a saved copy.
// The web files of the same stories belong to the web pages (STORY-133) and are not in here.
//
//   node docs/testing/s5-protected-amendments/amend-s132-new-look.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s132-new-look.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

/** From `start` up to (not including) `end`, each there once, is replaced by `text`. */
const block = (start, end, text) => ({ start, end, text });

const PINNED = `const SETS_WANTED = {
  light: { surface: '#F4F6F6', surfaceContainer: '#FFFFFF', hover: '#E9EDEC', pressed: '#DFE5E3', ink: '#121716', ink2: '#48514F', ink3: '#5F6866', disabled: '#98A19F', line: '#DCE1E0', edge: '#77827F', track: '#C6CECC', band: '#77827F', rangeFill: '#EDF1F0', chip: '#D9DFDD', high: '#98471B', low: '#3A5889', error: '#AE1F2B', onInk: '#FFFFFF' },
  dark: { surface: '#0E1211', surfaceContainer: '#181D1C', hover: '#222827', pressed: '#2B3231', ink: '#EDF1EF', ink2: '#AEB7B4', ink3: '#929C99', disabled: '#5E6866', line: '#2A3130', edge: '#75807D', track: '#3A4341', band: '#75807D', rangeFill: '#212827', chip: '#333B39', high: '#DE9F78', low: '#9DB4DB', error: '#F2918F', onInk: '#0E1211' },
} as const;
/** The emergency card and the filled button, the only things a colour changes. */
const THEMES_WANTED = {
  green: { light: { card: '#12362D', accent: '#1B4A3E' }, dark: { card: '#15392F', accent: '#275A4B' } },
  wine: { light: { card: '#4B1E27', accent: '#652A36' }, dark: { card: '#4F2029', accent: '#793643' } },
  blue: { light: { card: '#123149', accent: '#1B4462' }, dark: { card: '#15344C', accent: '#265376' } },
  graphite: { light: { card: '#2B302F', accent: '#3B4241' }, dark: { card: '#2D3332', accent: '#495150' } },
} as const;

`;

// [file, [[old, new, how often the old text is in the file] or block(...)]]; applied in order
const PLAN = [
  ['packages/ui/test/STORY-103.palettes.test.ts', [
    block('const coolLight = {', 'type Scheme = ', PINNED),
    block('const palettes = (): Record', "describe('STORY-103 type and shape", `type Name = keyof typeof THEMES_WANTED;
const palettes = (): Record<Name, Record<'light' | 'dark', Scheme>> => (ui as unknown as { palettes: Record<Name, Record<'light' | 'dark', Scheme>> }).palettes;
const WANT = (Object.keys(THEMES_WANTED) as Name[]).flatMap((p) => (['light', 'dark'] as const).map((m) => [p, m] as const));

describe('STORY-103 colour sets', () => {
  it.each(WANT)('STORY-103 STORY-132 AC1 %s %s has the values of docs/design/look/components.md', (p, m) => {
    const want = { ...SETS_WANTED[m], ...THEMES_WANTED[p][m] } as Scheme;
    const got = palettes()[p][m];
    expect(Object.fromEntries(Object.keys(want).map((k) => [k, got[k]?.toUpperCase()]))).toEqual(want);
  });
  it('STORY-103 AC1 the sets have the same role names, and \`color\` is Green', () => {
    const names = Object.keys(palettes().green.light).sort();
    for (const [p, m] of WANT) expect(Object.keys(palettes()[p][m]).sort()).toEqual(names);
    expect(ui.color).toEqual(palettes().green);
  });
  it.each(['light', 'dark'] as const)('STORY-103 AC3 in %s every status colour and chart series is the same in every colour', (m) => {
    const keys = Object.keys(palettes().green[m]).filter((k) => /^status|^chartSeries/.test(k));
    expect(keys.length).toBeGreaterThanOrEqual(25);
    for (const p of ['wine', 'blue', 'graphite'] as const) {
      for (const k of keys) expect([k, palettes()[p][m][k]]).toEqual([k, palettes().green[m][k]]);
      expect(palettes()[p][m]['accent']).not.toBe(palettes().green[m]['accent']);
    }
  });
});

`),
    ['expect(t(ui.type).label).toEqual({ size: 13, lineHeight: 18, weight: 500 });', 'expect(t(ui.type).label).toMatchObject({ size: 15, lineHeight: 20, weight: 500 });', 1],
    ['expect(t(ui.type).title).toEqual({ size: 16, lineHeight: 22, weight: 700 });', 'expect(t(ui.type).title).toMatchObject({ size: 15, lineHeight: 20, weight: 500 });', 1],
    ['expect(t(ui.type).hero).toEqual({ size: 34, lineHeight: 40, weight: 700 });', 'expect(t(ui.type).hero).toMatchObject({ size: 56, lineHeight: 56, weight: 400 });', 1],
    ['ui.type.value.size]).toEqual([15, 13, 22, 22]);', 'ui.type.value.size]).toEqual([15, 13, 24, 24]);', 1],
    ['toEqual([4, 8, 12, 16, 24, 32, 48, 64]);', 'toEqual([4, 8, 12, 16, 24, 32, 48, 64, 96]);', 1],
    ["it('STORY-103 groups and cards have radius 16', () => expect(ui.radius.md).toBe(16));", "it('STORY-103 STORY-132 surfaces have radius 20, controls 10; Calm keeps 16', () => expect([ui.radius.surface, ui.radius.control, ui.radiusInCalm.surface]).toEqual([20, 10, 16]));", 1],
  ]],
  ['packages/ui/test/STORY-103.palette-contrast.test.ts', [
    ['[`${s}OnContainer`, `${s}Container`, 8.5]', '[`${s}OnContainer`, `${s}Container`, 4.5]', 1],
    ["const set = (p: 'cool' | 'warm', m:", 'const set = (p: string, m:', 1],
    ["const SETS = [['cool', 'light'], ['cool', 'dark'], ['warm', 'light'], ['warm', 'dark']] as const;", "const SETS = ['green', 'wine', 'blue', 'graphite'].flatMap((p) => (['light', 'dark'] as const).map((m) => [p, m] as const));", 1],
    ["const good = set('cool', 'light');", "const good = set('green', 'light');", 1],
    ["statusHighOnContainer: good['statusHigh']! })).toContain('statusHighOnContainer on statusHighContainer < 8.5');", "statusHighOnContainer: '#B98E77' })).toContain('statusHighOnContainer on statusHighContainer < 4.5');", 1],
    ["'STORY-103 AC4 %s %s: no two status colours are closer than 6 for protan, deutan or tritan sight'", "'STORY-103 AC4 STORY-132 AC2 %s %s: High and Low, the two with a colour, are at least 6 apart for protan, deutan and tritan sight'", 1],
    ['    STATUS.forEach((a, i) => STATUS.slice(i + 1).forEach((b)', "    const COLOURED = ['statusHigh', 'statusLow'];\n    COLOURED.forEach((a, i) => COLOURED.slice(i + 1).forEach((b)", 1],
  ]],
  ['packages/core/test/STORY-102.appearance-preference.test.ts', [
    ["type Appearance = { palette: 'cool' | 'warm';", "type Appearance = { palette: 'green' | 'wine' | 'blue' | 'graphite';", 1],
    ['STORY-102 AC1 nothing stored is Cool and Same as device', 'STORY-102 AC1 nothing stored is Green and Same as device', 1],
    ["expect(api.parseAppearance(null)).toEqual({ palette: 'cool', mode: 'system' });", "expect(api.parseAppearance(null)).toEqual({ palette: 'green', mode: 'system' });", 1],
    ["it.each(['cool', 'warm'].flatMap(", "it.each(['green', 'wine', 'blue', 'graphite'].flatMap(", 1],
    [`['{"palette":"pink","mode":"dark"}', { palette: 'cool', mode: 'dark' }]`, `['{"palette":"pink","mode":"dark"}', { palette: 'green', mode: 'dark' }]`, 1],
    [`['{"palette":"warm","mode":"dim"}', { palette: 'warm', mode: 'system' }]`, `['{"palette":"wine","mode":"dim"}', { palette: 'wine', mode: 'system' }]`, 1],
    [`['{"mode":"light"}', { palette: 'cool', mode: 'light' }]`, `['{"mode":"light"}', { palette: 'green', mode: 'light' }]`, 1],
    [`['{"palette":"warm"}', { palette: 'warm', mode: 'system' }]`, `['{"palette":"blue"}', { palette: 'blue', mode: 'system' }]`, 1],
    [`['{"palette":"warm","mode":"dark","x":1}', { palette: 'warm', mode: 'dark' }]`, `['{"palette":"warm","mode":"dark","x":1}', { palette: 'green', mode: 'dark' }], // the choice of before this story: its mode is kept`, 1],
    ["['not json', { palette: 'cool',", "['not json', { palette: 'green',", 1],
    ["['null', { palette: 'cool',", "['null', { palette: 'green',", 1],
    [`['"warm"', { palette: 'cool',`, `['"warm"', { palette: 'green',`, 1],
    ["['', { palette: 'cool',", "['', { palette: 'green',", 1],
  ]],
  ['apps/mobile/test/STORY-001.STORY-073.text-size-change.test.ts', [
    ["    expect(found).toHaveLength(1);\n    expect(found[0]).toContain(\"kit.tsx: style={{ ...(twoRows ? { width: '50%' } : { flex: 1 })\"); // the tab bar, which its key draws anew\n", '    expect(found).toEqual([]);\n', 1],
    ["toContain(\"<View key={twoRows ? 'two-rows' : 'one-row'} accessibilityRole=\\\"tablist\\\"\");", "toContain('style={{ flex: 1, minHeight: size.tab,'); // the bottom bar: one row of equal parts at every text size (STORY-132)", 1],
  ]],
  ['apps/mobile/test/STORY-006.upload-screens.test.tsx', [
    ['Number(s.props.style.borderWidth)]).toEqual([1, 1.5])', 'Number(s.props.style.borderWidth ?? 0)]).toEqual([1, 0])', 1],
  ]],
  ['apps/mobile/test/STORY-026.dev-latest-status.test.tsx', [
    ['person={null} calm={false} online', 'person={null} calm online', 1], // one test alone in Standard has the page of STORY-132; Calm still has this one
  ]],
  ['apps/mobile/test/STORY-026.signed-results.test.tsx', [
    ["expect(at(html, 'trends-row-latest-LDL_C')).toContain('<50 mg/dL');", "expect(at(html, 'trends-row-latest-LDL_C')).toContain('<50');\n    expect(at(html, 'trends-row-LDL_C')).toContain('mg/dL');", 1],
    ['({ view: content(rows), onOpenCard: noop } as', "({ view: content(rows), onOpenCard: noop, look: 'calm' } as", 1],
  ]],
  ['apps/mobile/test/STORY-028.out-none-waiting.test.tsx', [
    ["toBeLessThan(ids.indexOf('summary-latest'));", "toBeLessThan(ids.indexOf(look === 'calm' ? 'summary-latest' : 'summary-other')); // a result with no range stands under \"No range or not sure\" in Standard", 1],
  ]],
  ['apps/mobile/test/STORY-028.summary-a11y.test.tsx', [
    ['<SummaryRegion {...(p as', '<SummaryRegion look="calm" {...(p as', 1],
    // the mark of High and Low is a drawing now (react-native-svg, whose double keeps no native props); that TalkBack skips everything inside the card is the test "inside the card the content is hidden from TalkBack by a wrapper"
    ["    for (const id of ['summary-status-LDL_C-icon-arrow_upward', 'summary-change-LDL_C-icon-trending_down']) {\n", "    expect(h.indexOf('summary-status-LDL_C-icon-arrow_upward')).toBeGreaterThan(h.indexOf('data-testid=\"summary-card-LDL_C\"'));\n    for (const id of ['summary-change-LDL_C-icon-trending_down']) {\n", 1],
  ]],
  ['apps/mobile/test/STORY-028.summary-slot.test.tsx', [
    ['<SummaryRegion {...(p as', '<SummaryRegion look="calm" {...(p as', 1], // the card: Calm; the list of Standard is in STORY-132.look
    ['High has arrow_upward and "High", Low has arrow_downward and "Low", in range has check_circle and "In range"', 'High has a triangle up and "High", Low a triangle down and "Low", and "In range" is its word alone', 1],
    ["    expect(idsOf(h)).toContain('summary-status-GLU_FASTING-icon-check_circle');\n", "    expect(text(byId(h, 'summary-status-GLU_FASTING-word'))).toBe('In range');\n", 1],
    ['summary-value uses type.value (22, weight 700) in Standard', 'summary-value uses type.value (24) in Standard', 1],
    ["render({ view }), 'summary-value-K'", "render({ view, look: 'standard' }), 'summary-value-K'", 2],
    ['      for (const k of TEXTS) {\n', "      for (const k of look === 'calm' ? TEXTS : ['name', 'value', 'unit']) {\n", 1],
    ["    expect(px(css(card)['min-height'])).toBeGreaterThanOrEqual(48);\n", "    expect(px(css(byId(render({ view: FULL, onOpenCard: noop, look: 'standard' }), 'summary-card-LDL_C'))['min-height'])).toBeGreaterThanOrEqual(48);\n", 1],
    ['const h = render({ view, ...p }); expect(summaryIds(h)', "const h = render({ view, look: 'standard', ...p }); expect(summaryIds(h)", 1],
    ["  it('STORY-028 Calm draws the same ids as Standard', () => {\n", "  it('STORY-028 Calm and Standard show the same results', () => {\n    const cards = (h: string) => idsOf(h).filter((i) => i.startsWith('summary-card-')).sort();\n", 1],
    ["    expect(summaryIds(render({ view, look: 'calm' }))).toEqual(summaryIds(render({ view })));\n", "    expect(cards(render({ view, look: 'standard' }))).toEqual(cards(render({ view, look: 'calm' })));\n    expect(cards(render({ view, look: 'standard' }))).toHaveLength(2);\n", 1],
  ]],
  ['apps/mobile/test/STORY-050.STORY-102.words-room.test.tsx', [
    ['roomy(words, 18 * 4.5 * 2);', 'roomy(words, 15 * 4.5 * 2);', 1],
    ["it.each([[false, 24], [true, 28]])('STORY-102 the words of a colour,", "it.each([[true, 28]])('STORY-102 the words of a colour,", 1], // Standard shows each colour as a small card with its name under it
  ]],
  ['apps/mobile/test/STORY-051.emergency-card-screen.test.tsx', [
    ["import { size, type as typeStd, typeCalm } from '@fhr/ui';", "import { size, typeLook } from '@fhr/ui';", 1],
    ['in the given order, each 56 or more high, a button', 'in the given order, each 48 or more high, a button', 1],
    ['toBeGreaterThanOrEqual(56)', 'toBeGreaterThanOrEqual(48)', 1],
    ['the order top to bottom: name, age, "Updated <date>", blood group, allergies, conditions, medicines, contact, the disclaimer;', 'the order top to bottom: name, age, blood group, allergies, contact (on the card), conditions, medicines, "Updated <date>", the disclaimer;', 1],
    ["['ec-title', 'ec-last-updated', 'ec-blood-group', 'ec-allergies', 'ec-conditions', 'ec-medicines', 'ec-contact'].map(at)", "['ec-title', 'ec-blood-group', 'ec-allergies', 'ec-contact', 'ec-conditions', 'ec-medicines', 'ec-last-updated'].map(at)", 1],
    ["toBe(fmt(cat.lastUpdated!, { date: i18n.formatDate('2026-12-19T08:30:00.000Z') }));", "toBe(`Updated ${i18n.formatDate('2026-12-19T08:30:00.000Z')}`);", 1],
    ["expect(at('ec-contact')).toBeLessThan(by(html, 'disclaimer-footer')!.at);", "expect(at('ec-last-updated')).toBeLessThan(by(html, 'disclaimer-footer')!.at);", 1],
    ['the blood group is type.value (Standard 36, Calm 44) and never scaled down', 'at 200% text the letters are as large as at normal text or larger, with the words under them (every text size and both forms of the card: STORY-132.look)', 1],
    ["const value = (html: string) => elements(html).find((e) => e.kind === 'Text' && e.text === 'O+')!;", "const value = (html: string) => elements(html).find((e) => e.kind === 'Text' && e.text === 'O')!;", 1],
    ['expect(Number(value(view()).props.style.fontSize)).toBe(typeStd.value.size); expect(Number(value(view({ look: \'calm\' })).props.style.fontSize)).toBe(typeCalm.value.size);', "expect(Number(value(view()).props.style.fontSize)).toBeGreaterThanOrEqual(typeLook.bloodPhone.size); expect(Number(value(view({ look: 'calm' })).props.style.fontSize)).toBeGreaterThanOrEqual(typeLook.bloodPhone.size); expect(pageText(view({ look: 'calm' }))).toContain('O positive'); expect(by(view(), 'ec-blood-group')!.props.accessibilityLabel).toBe('Blood group: O positive');", 1],
    ["expect(by(view({ canEdit: true }), 'ec-edit')!.text).toContain(cat.editShort!);", "expect(by(view({ canEdit: true }), 'ec-edit')!.text).toBe('');", 1], // a pencil at the top right; TalkBack hears "Edit card"
    ["expect(by(html, 'ec-last-updated')!.text).toContain('19 Dec 2026'); expect(by(html, 'ec-blood-group')!.text).toContain('O+'); expect(by(view(), 'ec-offline-saved'))", "expect(by(html, 'ec-last-updated')!.text).toContain('19 Dec 2026'); expect(by(html, 'ec-blood-group')!.props.accessibilityLabel).toBe('Blood group: O positive'); expect(by(view(), 'ec-offline-saved'))", 1],
    ['with the message and Try again under "Last updated"', 'with the message and Try again above it', 1],
    ["expect(by(html, 'ec-copy-failed')!.at).toBeGreaterThan(by(html, 'ec-last-updated')!.at); expect(by(html, 'ec-blood-group')!.text).toContain('O+');", "expect(by(html, 'ec-copy-failed')!.at).toBeLessThan(by(html, 'ec-blood-group')!.at); expect(by(html, 'ec-blood-group')!.props.accessibilityLabel).toBe('Blood group: O positive');", 1],
  ]],
  ['apps/mobile/test/STORY-057.document-uploader.test.tsx', [
    ["expect(at(screen(), 'report-title')).toBe('Lab report, 14 Jun 2026');", "expect(at(screen(), 'report-title')).toBe('Lab report');\n    expect(at(screen(), 'report-date')).toBe('14 Jun 2026');", 1],
    ["expect(at(undated, 'report-title')).toBe('Lab report, undated');", "expect(at(undated, 'report-title')).toBe('Lab report');", 1],
    // the type is the title and the date stands under it; the person stands beside Back, where the name is also heard
    ["['report-title', 'report-lab', 'report-doctor', 'report-person', 'report-chip-not-optimised',", "['report-title', 'report-date', 'report-lab', 'report-doctor', 'report-chip-not-optimised',", 1],
  ]],
  ['apps/mobile/test/STORY-058.person-sheet.test.tsx', [
    ["expect(text(byId(button(), 'whose-name'))).toBe('Mina Member (you)');", "expect(text(byId(button(), 'whose-button'))).toBe('Mina Member');", 1],
    ["expect(text(byId(other, 'whose-name'))).toBe('Xavier Xtra');", "expect(text(byId(other, 'whose-button'))).toBe('Xavier Xtra');", 1],
    ["expect(text(byId(html, 'whose-name'))).toBe('Everyone');", "expect(text(byId(html, 'whose-button'))).toBe('Everyone');", 1],
    ['it is a button whose height is at least 56 dp and whose long name wraps', 'it is a button whose height is at least 48 dp and whose long name wraps', 1],
    ["expect(el.tag).toBe('button');\n    expect(parseFloat(css(el)['min-height']!)).toBeGreaterThanOrEqual(56);", "expect(el.tag).toBe('button');\n    expect(parseFloat(css(el)['min-height']!)).toBeGreaterThanOrEqual(48);", 1],
  ]],
  ['apps/mobile/test/STORY-072.calm-mode-toggle.test.tsx', [
    ['Settings has a row labelled in words, "Appearance", with the current look as a sub-line', 'Settings has a row labelled in words, "Appearance" (Standard, whose colours stand beside it: "Size and layout"), with the current look as a sub-line', 1],
    ["expect(text(row)).toContain('Appearance');", "expect(text(row)).toContain(mode === 'calm' ? 'Appearance' : 'Size and layout');", 1],
  ]],
  ['apps/mobile/test/STORY-074.range-status.test.tsx', [
    ['render(<RangeStatus state={state} marker=', 'render(<RangeStatus size="doctor" state={state} marker=', 1],
    ["describe('STORY-074 AC3 the accessible label', () => {\n", `describe('STORY-074 STORY-132 AC6 the status in Standard and in Calm (OD-068); the pill with an icon is Doctor Mode\\'s', () => {
  it.each(['standard', 'calm'] as const)('STORY-074 AC2 STORY-132 AC6 %s: High and Low each have a shape of their own beside the word; the others are their word alone, so none is told by colour only', (size) => {
    const drawn = RANGE_STATES.map((s) => render(<RangeStatus size={size} state={s} />));
    expect(Object.fromEntries(RANGE_STATES.map((s, i) => [s, idsOf(drawn[i]!).filter((x) => x.startsWith('range-status-icon-')).length]))).toEqual({ high: 1, low: 1, in_range: 0, no_range: 0, unclear: 0 });
    expect(drawn.map((h) => text(byId(h, 'range-status-word')))).toEqual(WORDS);
    const shape = (h: string) => / d="([^"]+)"/.exec(h)?.[1];
    expect(shape(drawn[RANGE_STATES.indexOf('high')]!)).not.toBe(shape(drawn[RANGE_STATES.indexOf('low')]!));
  });
});

describe('STORY-074 AC3 the accessible label', () => {
`, 1],
  ]],
  ['apps/mobile/test/STORY-078.secure-screens.test.ts', [
    ["'lock', 'more', 'settings'", "'lock', 'settings'", 1], // the page "More" is gone (STORY-132 AC10)
    ["'aboutYou', 'more', 'family'", "'aboutYou', 'family'", 2],
  ]],
  ['apps/mobile/test/STORY-090.disclaimer-footer.test.tsx', [
    ['    expect(String(props.style.fontWeight)).toBe(String(t.weight));\n', "    // the heavier weight is a font file of its own (STORY-132 AC9)\n    expect(props.style.fontFamily === 'FHRText-Medium' ? '500' : String(props.style.fontWeight)).toBe(String(t.weight));\n", 1],
  ]],
  ['apps/mobile/test/STORY-093.home-slots.test.tsx', [
    ['const render = (el: React.ReactElement) =>', "/** \"Add\" is in the bottom bar of Standard (STORY-132 AC10). */\nconst ON_HOME = SLOTS.filter(([name]) => name !== 'AddReportFab');\nconst render = (el: React.ReactElement) =>", 1],
    ['is shown in its place: Show Doctor, emergency card, Values to check, summary, add a report', 'is shown in its place: Show Doctor, emergency card, Values to check, summary', 1],
    ['for (const [, id] of SLOTS) expect(at(id), id)', 'for (const [, id] of ON_HOME) expect(at(id), id)', 1],
    ['const order = SLOTS.map(', 'const order = ON_HOME.map(', 1],
    ['for (const [, id] of SLOTS) expect(html.split(', 'for (const [, id] of ON_HOME) expect(html.split(', 1],
  ]],
  ['apps/mobile/test/STORY-102.appearance-native-config.test.ts', [
    ['both palettes have window colours for light and dark', 'the four colours have window colours for light and dark', 1],
    ["      values: { fhr_surface_cool: p['cool']!['light']!['surface'], fhr_surface_warm: p['warm']!['light']!['surface'] },\n      valuesNight: { fhr_surface_cool: p['cool']!['dark']!['surface'], fhr_surface_warm: p['warm']!['dark']!['surface'] },\n", "      values: Object.fromEntries(['green', 'wine', 'blue', 'graphite'].map((n) => [`fhr_surface_${n}`, p[n]!['light']!['surface']])),\n      valuesNight: Object.fromEntries(['green', 'wine', 'blue', 'graphite'].map((n) => [`fhr_surface_${n}`, p[n]!['dark']!['surface']])),\n", 1],
  ]],
  ['apps/mobile/test/STORY-102.appearance-screen.test.tsx', [
    ["const look = (variant: 'setup' | 'settings', calm = false) =>", "// Standard has the colours in Settings itself (STORY-132 AC4, STORY-132.look); Calm has them here\nconst look = (variant: 'setup' | 'settings', calm = variant === 'settings') =>", 1],
    ["'appearance-palette-cool', 'appearance-palette-warm', 'appearance-mode-system'", "'appearance-palette-green', 'appearance-palette-wine', 'appearance-palette-blue', 'appearance-palette-graphite', 'appearance-mode-system'", 1],
    ["toEqual(['Colours', 'Mode']);", "toEqual(['Colour', 'Light or dark']);", 1],
    ['defaults are Cool and Same as device', 'defaults are Green and Same as device', 1],
    ["toEqual(['look-choice-standard', 'appearance-palette-cool', 'appearance-mode-system']);", "toEqual(['look-choice-standard', 'appearance-palette-green', 'appearance-mode-system']);", 1],
    ["'appearance-selected-cool'", "'appearance-selected-green'", 1],
    ['each row is at least 56 tall (Calm 72) and nothing is line-limited', 'each row is at least 72 tall in Calm and nothing is line-limited', 1],
    ['for (const [calm, min] of [[false, 56], [true, 72]] as const) {', 'for (const [calm, min] of [[true, 72]] as const) {', 1],
    ['two previews, hidden from TalkBack', 'a preview of each colour, hidden from TalkBack', 1],
    ["for (const p of ['cool', 'warm']) {", "for (const p of ['green', 'wine', 'blue', 'graphite']) {", 1],
    ["expect(radioIds(look('settings'))).toHaveLength(7);", "expect(radioIds(look('settings'))).toHaveLength(9);", 1],
    ['render(<P onBack={noop}', 'render(<P uiMode="calm" onBack={noop}', 1],
    ["expect(text(byId(html, 'settings-look-current'))).toBe('Standard');", "expect(text(byId(html, 'settings-look-current'))).toBe('Calm');", 1],
    [".toBe('Appearance: Standard');", ".toBe('Appearance: Calm');", 1],
  ]],
  ['apps/mobile/test/STORY-102.appearance-store.test.tsx', [
    ["it.each([['cool', 'light'], ['cool', 'dark'], ['warm', 'light'], ['warm', 'dark']])('STORY-102 AC14 AC16 saved %s %s: the first render uses it,", "it.each([['green', 'dark', 'green'], ['wine', 'light', 'wine'], ['blue', 'dark', 'blue'], ['graphite', 'light', 'graphite'], ['cool', 'dark', 'green'], ['warm', 'light', 'green']])('STORY-102 AC14 AC16 STORY-132 AC4 saved %s %s: the first render uses it,", 1],
    ['async (p, m) => {', 'async (p, m, shown) => {', 1],
    ['palettes()[p]![m]!', 'palettes()[shown]![m]!', 2],
    [`'{"palette":"warm","mode":"system"}'`, `'{"palette":"wine","mode":"system"}'`, 1],
    ["palettes()['warm']!['dark']!", "palettes()['wine']!['dark']!", 1],
    ['with no provider the colours are Cool and follow the device', 'with no provider the colours are Green and follow the device', 1],
    ["palettes()['cool']!['dark']!", "palettes()['green']!['dark']!", 1],
  ]],
  ['apps/mobile/test/STORY-102.dev-screen-colours.test.ts', [
    ["'appearance.tsx': [/useColorScheme/, /palettes\\[provided\\.palette\\]/],", "'appearance.tsx': [/useColorScheme/, /palettes\\[provided\\.palette\\]/, /theme \\? palettes\\[theme\\]\\[resolved\\]/],", 1], // the small cards of the colour choice each show their own colour
    ["    expect(found).toEqual([]);\n  });\n", `    expect(found).toEqual([]);
  });
  // the exception above opens a door: without this any screen could ask for a fixed colour (qa-lead, reports/qa-amend-new-look.md point 5)
  it('STORY-102 STORY-132 only the colour choice draws in a colour that was not chosen', () => {
    const users = (re: RegExp) => files(SRC).filter((p) => /\\.tsx?$/.test(p) && re.test(readFileSync(p, 'utf8'))).map((p) => relative(SRC, p)).sort();
    expect(users(/\\btheme=\\{/)).toEqual(['AppearanceChoice.tsx']);
    expect(users(/\\buseThemeColors\\(/)).toEqual(['appearance.tsx', join('emergency', 'CardFace.tsx')]);
  });
`, 1],
  ]],
  ['apps/mobile/test/STORY-103.dev-disabled-look.test.tsx', [
    ["function expectDisabled(e: El, kind: 'filled' | 'outlined' | 'text', label: string) {\n", "function expectDisabled(e: El, kind: 'filled' | 'outlined' | 'text', label: string) {\n  if (kind === 'outlined') expect(css(e).borderWidth, `${label} border width`).toBe(1.5);\n", 1],
    ["describe('STORY-103 AC11 disabled buttons (Android)', () => {\n", `/** The kit's buttons and rows in Standard (STORY-132 AC5): grey, or nothing behind the words, with no border, and words that still reach 4.5 to 1. */
function expectOff(e: El, ground: string, label: string) {
  const s = css(e);
  expect([s.opacity ?? 1, s.backgroundColor ?? 'transparent', s.borderWidth ?? 0], label).toEqual([1, ground, 0]);
  const colors = colorsIn(e);
  expect(colors.length, \`\${label} words\`).toBeGreaterThan(0);
  for (const x of colors) expect([c.ink2, c.ink3], \`\${label} word colour\`).toContain(x);
}

describe('STORY-103 AC11 disabled buttons (Android)', () => {
`, 1],
    ["[['primary', 'filled'], ['outlined', 'outlined'], ['text', 'text']] as const", "[['primary', c.hover], ['outlined', c.hover], ['text', 'transparent']] as const", 1],
    ['        expectDisabled(b, look, kind);\n', '        expectOff(b, look, kind);\n', 1],
    ['expect([s.backgroundColor, s.borderColor, s.borderWidth, s.opacity ?? 1]).toEqual([c.primary, c.primary, 2, 1]);', 'expect([s.backgroundColor, s.borderWidth, s.opacity ?? 1]).toEqual([c.accent, 0, 1]);', 1],
    ["    expectDisabled(row, 'outlined', 'row');\n", "    expectOff(row, 'transparent', 'row');\n", 1],
    ['[[240, 2, 38.4, 48], [320, 2, 44, 56], [320, 1, 22, 28], [1280, 2, 44, 56]]', '[[240, 2, 38.4, 48], [320, 2, 48, 56], [320, 1, 24, 28], [1280, 2, 48, 56]]', 1],
  ]],
  ['apps/mobile/test/STORY-103.dev-review-disabled.test.tsx', [
    ['keeps opacity 1 with the pale border; "Bigger" is as before', 'keeps opacity 1 on the grey of a button that is off; "Bigger" is as before', 1],
    ['expect([css(off).opacity ?? 1, css(off).borderColor, css(off).borderWidth, css(off).backgroundColor]).toEqual([1, c.outlineVariant, 1.5, \'transparent\']);\n    expect(wordColours(off)).toEqual([c.onSurfaceVariant]);', 'expect([css(off).opacity ?? 1, css(off).borderWidth, css(off).backgroundColor]).toEqual([1, 0, c.hover]);\n    expect(wordColours(off)).toEqual([c.ink3]);', 1],
  ]],
  ['apps/mobile/test/STORY-103.system-font.test.tsx', [
    ["it('STORY-103 AC8 no style sets a font family (guard)', () => expect(sources().filter(([, s]) => /\\bfontFamily\\s*:/.test(s)).map(([f]) => f)).toEqual([]));", `// STORY-132 AC9: the app brings its own fonts. One file says which; the large letters of the card and the numbers in a chart name theirs; every other text goes through src/text.tsx
  it('STORY-103 AC8 STORY-132 AC9 a font is named in one place, and Calm has the phone\\'s own (guard)', () => {
    expect(sources().filter(([, s]) => /\\bfontFamily\\s*:/.test(s)).map(([f]) => f).sort()).toEqual([join('emergency', 'EmergencyCard.tsx'), 'text.tsx', join('trends', 'LookChartView.tsx')]);
    expect(sources().filter(([f, s]) => f !== 'text.tsx' && /import \\{[^}]*\\bText\\b[^}]*\\} from 'react-native'/.test(s)).map(([f]) => f)).toEqual([]);
  });`, 1],
  ]],
  ['apps/mobile/test/STORY-104.controls.test.tsx', [
    ['an outlined button has a 1.5 dp outline border and primary words', 'a second button is grey with no border, and its words are in full ink', 1],
    ["expect([css(b)['border-width'], css(b)['border-color']]).toEqual(['1.5px', color.light.outline]);", "expect([num(css(b)['border-width'] ?? '0'), css(b)['background-color']]).toEqual([0, color.light.hover]);", 1],
    ['banner and snackbar use radius.md', 'a banner and the snackbar are controls (radius 10)', 1],
    ["expect(all(banner, (e) => num(css(e)['border-radius']) === radius.md)).toHaveLength(1);\n    expect(radius.md).toBe(16);", "expect(all(banner, (e) => num(css(e)['border-radius']) === radius.control)).toHaveLength(1);\n    expect(radius.control).toBe(10);", 1],
    ["expect(all(snack, (e) => num(css(e)['border-radius']) === radius.md)).toHaveLength(1);", "expect(all(snack, (e) => num(css(e)['border-radius']) === radius.control)).toHaveLength(1);", 1],
  ]],
  ['apps/mobile/test/STORY-104.grouped-list.test.tsx', [
    ['const list = (): ReactElement => {', 'const inCalm = (el: ReactElement) => <LookSizes calm><kit.ScaleProvider scale="calm">{el}</kit.ScaleProvider></LookSizes>;\nconst list = (): ReactElement => {', 1],
    ["const kit = await import('../src/kit.tsx');", "const kit = await import('../src/kit.tsx');\nconst { LookSizes } = await import('../src/regular-sizes.tsx');", 1],
    ["import { color, radius, size, space, type } from '@fhr/ui';", "import { color, radiusInCalm, size, space, typeCalm } from '@fhr/ui';", 1],
    ["describe('STORY-104 grouped list (Android)', () => {\n", `describe('STORY-104 STORY-132 AC5 a group in Standard (Android)', () => {
  it('STORY-104 STORY-132 AC5 rows on the page with no block and no lines, a heading in full ink, each row at least 48 with its name, role and chevron', () => {
    const html = render(list());
    const g = css(byId(html, 'group'));
    expect([g['background-color'], g['border-radius']]).toEqual([undefined, undefined]);
    expect(['a', 'b'].map((id) => num(css(byId(html, id))['border-bottom-width'] ?? '0'))).toEqual([0, 0]);
    expect(all(byId(html, 'group')!, (e) => e.attrs['data-testid'] === 'row-separator')).toEqual([]);
    expect(all(html, (e) => text(e) === 'Account' && css(e)['color'] === color.light.ink).length).toBeGreaterThan(0);
    const row = byId(html, 'a')!;
    expect(num(css(row)['min-height'])).toBeGreaterThanOrEqual(size.target);
    expect([row.attrs['role'], row.attrs['aria-label'], all(row, (e) => e.attrs['data-testid'] === 'row-chevron').length]).toEqual(['button', 'Family', 1]);
  });
});

describe('STORY-104 grouped list in Calm (Android)', () => {
`, 1],
    ['const html = render(list());\n    const g = css(byId(html, \'group\'));\n    expect(g[\'background-color\']).toBe(color.light.surfaceContainer);\n    expect(num(g[\'border-radius\'])).toBe(radius.md);', 'const html = render(inCalm(list()));\n    const g = css(byId(html, \'group\'));\n    expect(g[\'background-color\']).toBe(color.light.surfaceContainer);\n    expect(num(g[\'border-radius\'])).toBe(radiusInCalm.md);', 1],
    ["=== type.bodySmall.size).length", "=== typeCalm.bodySmall.size).length", 1],
    ["    const html = render(list());\n    const lines =", "    const html = render(inCalm(list()));\n    const lines =", 1],
    ["    const html = render(list());\n    const row = byId(html, 'a')!;\n    expect(num(css(row)['min-height'])).toBeGreaterThanOrEqual(size.targetMain);", "    const html = render(inCalm(list()));\n    const row = byId(html, 'a')!;\n    expect(num(css(row)['min-height'])).toBeGreaterThanOrEqual(size.targetMain);", 1],
  ]],
  ['apps/mobile/test/STORY-105.family-groups.test.tsx', [
    ['people and the actions that open something are rows with a chevron; "Add a person"', 'people are rows with their initials, the actions that open something rows with a chevron; "Add a person"', 1],
    ['expect(chevrons(html, a), a).toBe(button ? 0 : 1);', "expect(chevrons(html, a), a).toBe(button || a.startsWith('family-person-') ? 0 : 1);", 1],
  ]],
  ['apps/mobile/test/STORY-105.settings-groups.test.tsx', [
    ["const rows = (html: string): string[] => all(html, (e) => e.attrs['data-testid'] === 'group').flatMap((g) => all(g,", "/** Standard has no blocks around its rows (STORY-132 AC5), so they are looked for on the whole page. */\nconst rows = (html: string): string[] => [html].flatMap((g) => all(g,", 1],
    ['the rows are in a group, in the same order, each with a chevron', 'the rows are in the same order, each with a chevron', 1],
    ['"Sign out" is a text button outside the group', '"Sign out" is the last row and has no chevron: it opens nothing', 1],
    ["    expect(all(html, (e) => e.attrs['data-testid'] === 'group').flatMap((g) => all(g, (e) => e.attrs['data-testid'] === 'signout-button'))).toEqual([]);\n    expect(byId(html, 'signout-button')).not.toBeNull();", "    expect(html.indexOf('signout-button')).toBeGreaterThan(html.indexOf('settings-about'));\n    expect(all(byId(html, 'signout-button')!, (e: El) => e.attrs['data-testid'] === 'row-chevron')).toEqual([]);", 1],
  ]],
  ['apps/mobile/test/STORY-106.status-pill.test.tsx', [
    ["import { color, type, typeCalm } from '@fhr/ui';", "import { color, typeDoctor } from '@fhr/ui';", 1],
    ["const { Chip } = await import('../src/kit.tsx');", "const { Chip, ScaleProvider } = await import('../src/kit.tsx');\nconst { LookSizes } = await import('../src/regular-sizes.tsx');\n// the pill is Doctor Mode's (STORY-132 AC6, OD-068); Standard and Calm say the status in words, High and Low with a shape: STORY-074.range-status, STORY-132.calm-look\nconst inCalm = (el: React.ReactElement) => <LookSizes calm><ScaleProvider scale=\"calm\">{el}</ScaleProvider></LookSizes>;", 1],
    ['render(<P state={state} testId="s" {...extra} />)', 'render(inCalm(<P state={state} size="doctor" testId="s" {...extra} />))', 1],
    ['toEqual([type.caption.size, \'700\'])', "toEqual([typeDoctor.label.size, '700'])", 1],
    ["it.each([['standard', 18, type.caption.size, 4, 12], ['calm', 24, typeCalm.bodySmall.size, 6, 14]] as const)", "it.each([['doctor', 40, typeDoctor.label.size, 8, 16]] as const)", 1],
    ['render(<Chip testID="x">No phone</Chip>)', 'render(inCalm(<Chip testID="x">No phone</Chip>))', 1],
  ]],
  ['apps/mobile/test/STORY-106.tab-indicator.test.tsx', [
    ['only the selected tab has the pill, in primaryContainer with full radius', 'no tab has a pill; the chosen one is marked by its ink and its stronger word, and says that it is selected', 1],
    ["    expect(pills).toEqual([0, 0, 1, 0]);\n    const pill = css(byId(html, 'tab-pill'));\n    expect([pill['background-color'], num(pill['border-radius'])]).toEqual([color.light.primaryContainer, 999]);\n", "    expect(pills).toEqual([0, 0, 0, 0]);\n", 1],
    ['the selected word is primary 700, the others onSurfaceVariant 400', 'the selected word is in full ink and the stronger font, the others in the second ink', 1],
    ["word(html, 'nav-trends', 'trends')['font-weight']]).toEqual([color.light.primary, '700']);", "word(html, 'nav-trends', 'trends')['font-family']]).toEqual([color.light.ink, 'FHRText-Medium']);", 1],
    ["word(html, 'nav-home', 'home')['font-weight']]).toEqual([color.light.onSurfaceVariant, '400']);", "word(html, 'nav-home', 'home')['font-family']]).toEqual([color.light.ink2, 'FHRText-Regular']);", 1],
  ]],
  ['apps/mobile/test/STORY-107.range-line.test.tsx', [
    ["[['standard', '24'], ['calm', '28']]", "[['standard', '18'], ['calm', '28']]", 1],
    ["[['in_range', '150', 'statusInRange', 'path'], ['high', '900', 'statusHigh', 'path'], ['low', '3', 'statusLow', 'path']]", "[['in_range', '150', 'ink', 'path'], ['high', '900', 'high', 'path'], ['low', '3', 'low', 'path']]", 1],
    ["'stroke')).toBe(c['surfaceContainer']);", "'stroke')).toBe(c['ground']);", 1],
    ["    expect(used(html, 'line-segment', 'fill')).toBe(c['chartBandFill']);\n    expect(used(html, 'line-segment', 'stroke')).toBe(c['outline']);\n", "    expect(used(html, 'line-segment', 'fill')).toBe(c['band']);\n", 1],
    ["used(html, 'line-track', 'fill')).toBe(c['outline']);", "used(html, 'line-track', 'fill')).toBe(c['track']);", 1],
    ['a hollow marker with a 2.5 dp outline in the status colour', 'a hollow marker with an outline in the ink of its status', 1],
    ["toBe(c['statusInRange']);\n    expect(String(used(html, 'line-marker', 'fill'))).not.toBe(c['statusInRange']);", "toBe(c['ink']);\n    expect(String(used(html, 'line-marker', 'fill'))).toBe(c['ground']);", 1],
  ]],
  ['apps/mobile/test/STORY-108.value-lines.test.tsx', [
    ["import { createI18n } from '@fhr/i18n';", "import { createI18n } from '@fhr/i18n';\nimport { color } from '@fhr/ui';", 1],
    ['an outlined "Check it" before "Done", which stays the main button', 'a second button "Check it" (grey, in Calm outlined) before "Done", which stays the main button', 1],
    ["expect(button.props.style.backgroundColor).toBe('transparent');", "expect(button.props.style.backgroundColor).toBe(look === 'calm' ? 'transparent' : color.light.hover);", 1],
  ]],
  ['apps/mobile/test/STORY-120.home-check-card.test.tsx', [
    ["useScale: () => ({ heading: {}, body: {} }), Banner: 'View', Button: 'Pressable' }));", "useScale: () => ({ heading: {}, body: {}, small: {}, label: {}, gap: {}, regular: { value: {} } }), Banner: 'View', Button: 'Pressable', Heading: 'Text', Sheet: 'View' }));", 1],
  ]],
  ['apps/mobile/test/STORY-120.home-still.test.tsx', [
    ["describe('STORY-120 the Standard \"Add a report\" button', () => {\n  it('STORY-120 AC6 floats and does not wait for the results', async () => {", "describe('STORY-120 \"Add a report\" in Standard', () => {\n  it('STORY-120 AC6 STORY-132 AC10 is not on the page: \"Add\" is in the bottom bar, which waits for no result', async () => {", 1],
    ["expect(s.visible).toContain('add-report');", "expect(s.visible).not.toContain('add-report');", 1],
  ]],
  ['apps/mobile/test/STORY-120.home-order.test.tsx', [
    ["const { MoreScreen } = await import('../src/MoreScreen.tsx');", "const { PersonSheet } = await import('../src/person/PersonSheet.tsx');", 1],
    ['what is said about the person, Values to check, the results, and the floating button last', 'what is said about the person, Values to check and the results ("Add" is in the bottom bar, STORY-132 AC10)', 1],
    ["'people-failed', 'values-to-check', 'summary', 'fab']);\n  });\n  it('STORY-120 AC1 AC5 Calm:", "'people-failed', 'values-to-check', 'summary']);\n  });\n  it('STORY-120 AC1 AC5 Calm:", 1],
    ['STORY-120 AC2 More has Settings', 'STORY-120 AC2 STORY-132 AC10 the sheet behind the name has Settings and Activity', 1],
    ["expect(ids(render(<MoreScreen onFamily={noop} onActivity={noop} onSettings={noop} />))).toContain('more-settings');", "const html = render(<PersonSheet people={[{ id: 'p', name: 'Asha Synthetic', age: 40 }]} selectedId=\"p\" onPick={noop} onClose={noop} menu={{ onSettings: noop, onActivity: noop }} />);\n    for (const id of ['more-settings', 'more-activity']) expect(ids(html)).toContain(id);", 1],
  ]],
  ['apps/mobile/test/STORY-120.person-room.test.tsx', [
    ["const room = (calm: boolean) => height(renderToString(<PersonBar choice={{} as never} tab=\"home\" calm={calm} part=\"button\" />));", "// on Standard Home the name is the page's title (STORY-132 AC10): one line of it, and the emergency card stands beside it, so a second line moves no button\nconst menu = { onSettings: () => {}, onActivity: () => {} };\nconst room = (calm: boolean) => height(renderToString(<PersonBar choice={{} as never} tab=\"home\" calm={calm} part=\"button\" {...(calm ? {} : { menu })} />));", 1],
    ['expanded={false} calm={calm} onOpen={() => {}} />));', 'expanded={false} calm={calm} title={!calm} onOpen={() => {}} />));', 1],
    ["it.each([[false, 1, 22], [true, 1, 30], [false, 2, 22], [true, 2, 30]])('STORY-120 AC5 calm %s at font scale %s: room and button are both two lines high', (calm, fontScale, line) => {", "it.each([[false, 1, 36], [true, 1, 60], [false, 2, 70], [true, 2, 60]])('STORY-120 AC5 calm %s at font scale %s: room and button are equally high, with room for the name', (calm, fontScale, line) => {", 1],
    ['toBeGreaterThanOrEqual(2 * line * fontScale);', 'toBeGreaterThanOrEqual(calm ? line * fontScale : line);', 1],
    ['expect([room(false), button(false)]).toEqual([48, 48]);', 'expect([room(false), button(false)]).toEqual([56, 56]);', 1],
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
  const done = Array.isArray(first) ? !before.includes(first[0]) && before.includes(first[1]) || (first[1].includes(first[0]) && before.includes(first[1])) : !before.includes(first.start) && before.includes(first.text);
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
