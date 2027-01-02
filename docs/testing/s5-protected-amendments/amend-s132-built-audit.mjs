#!/usr/bin/env node
// Amendment for the audit of the built Android app in the new look (design-manager and clinical-data-specialist, 2 January 2027; docs/design/look/components.md section 13). Left unapplied; the team lead applies it with the code,
// AFTER amend-s129-regular-sizes, amend-s130-range-bar, amend-s132-new-look, amend-s132-flows and amend-s134-check-page.
// CHANGED ASSERTIONS. The qa-lead agreed on 2 January 2027 with the lines asked for in points 2, 4 and 6, which are in. What changes, and where Standard is checked now (all files below are in apps/mobile/test):
//   1. The page after saving: the sentences "The app read ..." and "... waiting to be checked" are not in Standard; the button says "Check 3 values" and is the filled one, and who may not check reads "3 values to check".
//      "In Trends" is one shorter sentence in both looks. Calm keeps its lines and buttons. STORY-132.fewer-words.test.tsx. SAYS in packages/core/test/helpers/saved-screen-job.ts is also read by the web test.
//   2. A report: "in Trends", "waiting to be checked" and "were read" are not in Standard; what nothing else says stays (cannot show in Trends, no date, nothing read). The old sentences are now checked in Calm. STORY-132.fewer-words.
//   3. The paragraph about the bars on a report is behind the "?" in Standard, as on Home; the old check runs in Calm. STORY-132.fewer-words. No protected file changes for it: the old check is in unprotected tests (STORY-130.range-bar).
//   4. A second button is a thin line without a fill; grey is only a button that is switched off. STORY-132.built-numbers.
//   5. Back shows only the arrow where it names no page; TalkBack still says "Back". STORY-132.built-numbers.
//   6. The chosen person has a tick; the word "Selected" is heard, not seen. A person who cannot be chosen has no frame in Standard: pale words, and the reason in words. STORY-132.states.
//   7. The pencil of the emergency card has its word "Edit". STORY-132.built-numbers.
//   8. "Check before saving": who it is for and the type are one row each, which opens its sheet as a whole; the lines about the pages stand under the title. STORY-132.forms.
//
//   node docs/testing/s5-protected-amendments/amend-s132-built-audit.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s132-built-audit.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const CALM_IMPORT = "const { LookSizes } = await import('../src/regular-sizes.tsx');\n";

// [file, [[old, new, how often the old text is in the file]]]; applied in order
const PLAN = [
  ['packages/core/test/helpers/saved-screen-job.ts', [
    ["allInTrends2: 'They are in Trends, marked \"Unverified\". Compare them with your own copy.'", "allInTrends2: '2 values in Trends, unverified. Compare them with your own copy.'", 1],
    ["allInTrends1: 'It is in Trends, marked \"Unverified\". Compare it with your own copy.', someInTrends1: '1 of them is in Trends, marked \"Unverified\". Compare it with your own copy.'",
      "allInTrends1: '1 value in Trends, unverified. Compare it with your own copy.', someInTrends1: '1 value in Trends, unverified. Compare it with your own copy.'", 1],
    ["  page1: '1 page could not be read.'", "  check1: '1 value to check', check2: '2 values to check',\n  page1: '1 page could not be read.'", 1],
  ]],
  ['apps/mobile/test/STORY-108.saved-screen.test.tsx', [
    ["(Android, %s)', (look) => {\n", "(Android, %s)', (look) => {\n  // Standard (STORY-132): the number read is not said again, and who may not check reads how many wait; Calm keeps its sentences\n  const plain = look === 'standard';\n  const read: [string, string][] = plain ? [] : [['read', SAYS.read2]];\n", 1],
    ["toEqual([['read', SAYS.read2], ['trends', SAYS.allInTrends2]]);", "toEqual([...read, ['trends', SAYS.allInTrends2]]);", 1],
    ["toEqual([['waiting', SAYS.allWait2]]);", "toEqual([['waiting', plain ? SAYS.check2 : SAYS.allWait2]]);", 1],
    ["expect(said).toContainEqual(['waiting', SAYS.waitingMaybe1]);", "expect(said).toContainEqual(['waiting', plain ? SAYS.check1 : SAYS.waitingMaybe1]);", 1],
    ["toEqual([['waiting', SAYS.allWait2], ['pages-unread'", "toEqual([['waiting', plain ? SAYS.check2 : SAYS.allWait2], ['pages-unread'", 1],
    ["toEqual([['read', SAYS.read2], ['trends', SAYS.allInTrends2], ['rows-unread'", "toEqual([...read, ['trends', SAYS.allInTrends2], ['rows-unread'", 1],
  ]],
  ['apps/mobile/test/STORY-108.value-lines.test.tsx', [
    ["%s: read, in Trends, waiting, in that order, after whose reports', (look) => {", "%s: read (Calm), in Trends, waiting, in that order, after whose reports', (look) => {", 1],
    ["    expect(by(h, 'upload-values-read')!.text).toBe(n(cat.values.read_other!, 3));\n", "    const calm = look === 'calm';\n    expect(by(h, 'upload-values-read')?.text).toBe(calm ? n(cat.values.read_other!, 3) : undefined);\n", 1],
    ["toContain('2 of them are in Trends');", "toBe('2 values in Trends, unverified. Compare them with your own copy.');", 1],
    ["    expect(by(h, 'upload-values-waiting')!.text).toBe(`${n(cat.values.waiting_one!, 1)} ${cat.values.waitingTrends_one}`);\n    expect(by(h, 'upload-saved')!.at).toBeLessThan(by(h, 'upload-values-read')!.at);\n",
      "    expect(by(h, 'upload-values-waiting')!.text).toBe(calm ? `${n(cat.values.waiting_one!, 1)} ${cat.values.waitingTrends_one}` : '1 value to check');\n    expect(by(h, 'upload-saved')!.at).toBeLessThan(by(h, calm ? 'upload-values-read' : 'upload-values-trends')!.at);\n    expect(by(h, 'upload-values-trends')!.at).toBeLessThan(by(h, 'upload-values-waiting')!.at);\n", 1],
    ["const saved = (values: Record<string, unknown> = {}) => render(<UploadSaved result={R(values) as never} personName=\"Asha Synthetic\" onDone={noop} />);", "const saved = (values: Record<string, unknown> = {}, look?: 'calm') => render(<UploadSaved result={R(values) as never} personName=\"Asha Synthetic\" look={look} onDone={noop} />);", 1],
    ["a waiting value that cannot be drawn gets no promise of a chart', () => {\n", "a waiting value that cannot be drawn gets no promise of a chart; Standard promises none at all', () => {\n    for (const o of [{ undrawable: true }, { dated: false }, {}]) expect(by(saved(o), 'upload-values-waiting')!.text).toBe('1 value to check');\n", 1],
    ["by(saved({ undrawable: true }), 'upload-values-waiting')", "by(saved({ undrawable: true }, 'calm'), 'upload-values-waiting')", 1],
    ["by(saved({ toCheck: 2, undrawable: true }), 'upload-values-waiting')", "by(saved({ toCheck: 2, undrawable: true }, 'calm'), 'upload-values-waiting')", 1],
    ["a second button \"Check it\" (grey, in Calm outlined) before \"Done\", which stays the main button', (look) => {", "a button that says how many, before \"Done\". In Standard it is the main button; in Calm \"Done\" stays it', (look) => {", 1],
    ["      expect(button.text).toBe('Check it');\n      expect(button.props.style.backgroundColor).toBe(look === 'calm' ? 'transparent' : color.light.hover);\n      expect(button.props.style.borderColor).not.toBe('transparent');\n      expect(by(h, 'upload-done')!.props.style.backgroundColor).not.toBe('transparent');\n",
      "      const done = by(h, 'upload-done')!.props.style.backgroundColor;\n      expect(button.text).toBe(look === 'calm' ? 'Check it' : 'Check 1 value');\n      expect([button.props.style.backgroundColor, done]).toEqual(look === 'calm' ? ['transparent', color.light.accent] : [color.light.accent, 'transparent']);\n      if (look === 'calm') expect(button.props.style.borderColor).not.toBe('transparent');\n", 1],
  ]],
  ['apps/mobile/test/STORY-057.document-uploader.test.tsx', [
    ["const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');\n", `const { ReportScreen } = await import('../src/reports/ReportScreen.tsx');\n${CALM_IMPORT}`, 1],
    ["const at = (html: string, id: string) =>", "const calmScreen = (report: Partial<Props['report']> = {}) => render(<LookSizes calm><ReportScreen report={{ ...base, ...report } as Props['report']} onBack={noop} onRetry={noop} /></LookSizes>);\nconst at = (html: string, id: string) =>", 1],
    ["handwritten: true, removedPages: 2 }), (e) =>", "handwritten: true, removedPages: 2, values: { read: 3, checked: 3, waiting: 0, notDrawn: 1 } as never }), (e) =>", 1],
    ["  it('STORY-057 AC-6 the values line, five cases', () => {\n", "  it('STORY-057 AC-6 the values line, five cases (the first three in Calm; in Standard the page shows them by itself, STORY-132)', () => {\n    for (const values of [{ read: 5, checked: 0, waiting: 5 }, { read: 5, checked: 3, waiting: 2 }, { read: 4, checked: 4, waiting: 0 }]) {\n      const html = screen({ values });\n      expect(byId(html, 'report-values-line')).toBeNull();\n      if (values.waiting > 0) expect(text(byId(html, 'report-values-waiting'))).toBe(`${values.waiting} values to check`); else expect(byId(html, 'report-values-waiting')).toBeNull();\n    }\n", 1],
    ["at(screen({ values: { read: 5, checked: 0, waiting: 5 } }), 'report-values-line')", "at(calmScreen({ values: { read: 5, checked: 0, waiting: 5 } }), 'report-values-line')", 1],
    ["at(screen({ values: { read: 5, checked: 3, waiting: 2 } }), 'report-values-line')", "at(calmScreen({ values: { read: 5, checked: 3, waiting: 2 } }), 'report-values-line')", 1],
    ["at(screen({ values: { read: 4, checked: 4, waiting: 0 } }), 'report-values-line')", "at(calmScreen({ values: { read: 4, checked: 4, waiting: 0 } }), 'report-values-line')", 1],
  ]],
  ['apps/mobile/test/STORY-104.controls.test.tsx', [
    ["a second button is grey with no border, and its words are in full ink", "a second button is a thin line without a fill, and its words are in full ink", 1],
    ["expect([num(css(b)['border-width'] ?? '0'), css(b)['background-color']]).toEqual([0, color.light.hover]);", "expect([num(css(b)['border-width'] ?? '0'), css(b)['border-color'], css(b)['background-color']]).toEqual([1, color.light.track, 'transparent']);", 1],
  ]],
  ['apps/mobile/test/STORY-062.admin-menu.test.tsx', [
    ["    expect(text(byId(html, 'owner-only-back'))).toContain('Back');\n", "    // Standard draws the arrow; TalkBack says the word (STORY-132)\n    expect(byId(html, 'owner-only-back')!.attrs['aria-label']).toBe('Back');\n", 1],
  ]],
  ['apps/mobile/test/STORY-064.profile-form.test.tsx', [
    ["    expect(text(byId(html, 'not-allowed-back'))).toContain('Back');\n", "    // Standard draws the arrow; TalkBack says the word (STORY-132)\n    expect(byId(html, 'not-allowed-back')!.attrs['aria-label']).toBe('Back');\n", 1],
  ]],
  ['apps/mobile/test/STORY-058.person-sheet.test.tsx', [
    ["exactly one row is selected: a check and the word \"Selected\"', () => {", "exactly one row is selected: a check, and the word \"Selected\" for TalkBack', () => {", 1],
    ["    expect(text(marks[0]!)).toContain('Selected');\n", "    expect(all(marks[0]!, (e) => e.tag === 'svg')).toHaveLength(1);\n    expect(byId(html, 'whose-row-p-x')!.attrs['aria-label']).toMatch(/, Selected$/);\n", 1],
    ["  it('STORY-058 the selected word is text, not only an icon or a colour', () => {\n    expect(pageText(sheet())).toContain('Selected');\n", "  it('STORY-058 STORY-132 who is selected is a sign and not a colour; the word is heard with its row, and only there', () => {\n    const html = sheet();\n    expect(pageText(html)).not.toContain('Selected');\n    expect(all(html, (e) => /, Selected$/.test(e.attrs['aria-label'] ?? ''))).toHaveLength(1);\n", 1],
    ["const { PersonSheet, WhoseButton, WhoseGone, WhoseNotSaved } = await import('../src/person/PersonSheet.tsx');\n", `const { PersonSheet, WhoseButton, WhoseGone, WhoseNotSaved } = await import('../src/person/PersonSheet.tsx');\n${CALM_IMPORT}`, 1],
    ["toEqual(['whose-selected-everyone']);\n", "toEqual(['whose-selected-everyone']);\n    expect(all(html, (e) => e.attrs['aria-selected'] === 'true').map((e) => e.attrs['data-testid'])).toEqual(['whose-row-everyone']);\n", 1],
    ["describe('STORY-058 Everyone belongs to Reports only', () => {\n", "describe('STORY-058 the chosen row in Calm', () => {\n  it('STORY-058 Calm keeps the word \"Selected\" on the chosen row', () => {\n    const html = render(<LookSizes calm><PersonSheet people={visibleSet} selectedId=\"p-x\" everyone={false} showEveryone={false} status=\"ready\" offline={false} onPick={noop} onClose={noop} onRetry={noop} /></LookSizes>);\n    expect(text(byId(html, 'whose-selected-p-x'))).toContain('Selected');\n  });\n});\n\ndescribe('STORY-058 Everyone belongs to Reports only', () => {\n", 1],
  ]],
  ['apps/mobile/test/STORY-051.emergency-card-screen.test.tsx', [
    ["import { size, typeLook } from '@fhr/ui';", "import { color, size, typeLook } from '@fhr/ui';", 1],
    ["expect(by(view({ canEdit: true }), 'ec-edit')!.text).toBe('');", "expect(by(view({ canEdit: true }), 'ec-edit')!.text).toBe(cat.editShort);", 1],
    ["not pressable, faded, and the label says so', () => {", "not pressable, pale, and the label says so', () => {", 1],
    ["    expect([Number(r.props.style.opacity ?? 1), Number(r.props.style.borderWidth)]).toEqual([1, 1.5]); expect(String(r.props.accessibilityLabel))", "    // no frame in Standard (STORY-132): the words are pale and the reason stands under them\n    expect([Number(r.props.style.opacity ?? 1), r.props.style.borderWidth]).toEqual([1, undefined]); expect(elements(html).find((e) => e.kind === 'Text' && e.text === 'Ravi Synthetic')!.props.style.color).toBe(color.light.ink3); expect(String(r.props.accessibilityLabel))", 1],
  ]],
  ['apps/mobile/test/STORY-051.emergency-cold-start.test.tsx', [
    ["no person id, faded like an unavailable row', () => {", "no person id, pale like an unavailable row', () => {", 1],
    ["expect([Number(o.props.style.opacity ?? 1), Number(o.props.style.borderWidth)]).toEqual([1, 1.5]);", "expect([Number(o.props.style.opacity ?? 1), o.props.style.borderWidth]).toEqual([1, undefined]); // no frame in Standard (STORY-132)", 1],
  ]],
  ['apps/mobile/test/STORY-103.dev-disabled-look.test.tsx', [
    ["        const row = byId(tree, id);\n        expectDisabled(row, 'outlined', id);\n", "        const row = byId(tree, id);\n        // Standard: a row of the look, without a frame (STORY-132)\n        if (look === 'calm') expectDisabled(row, 'outlined', id); else expectOff(row, 'transparent', id);\n", 1],
  ]],
  ['apps/mobile/test/STORY-009.repeat-warning.test.tsx', [
    ["the order: person, type, suggestions, result lines, the warning", "the order: result lines, person, type, suggestions, the warning", 1],
    ["inOrder(h, ['upload-person-line', 'upload-type-chip', 'upload-suggest', 'upload-kept-pages', 'upload-repeat', 'upload-repeat-same', 'upload-repeat-skip', 'upload-repeat-save', 'upload-save-reason', 'upload-save', 'upload-cancel']);", "inOrder(h, ['upload-kept-pages', 'upload-person-line', 'upload-type-chip', 'upload-suggest', 'upload-repeat', 'upload-repeat-same', 'upload-repeat-skip', 'upload-repeat-save', 'upload-save-reason', 'upload-save', 'upload-cancel']);", 1],
  ]],
  ['apps/mobile/test/STORY-011.upload-suggestions.test.tsx', [
    ["and Change is a button of 48 dp or more that TalkBack names \"Change type\"', () => {", "and the row is a button of 48 dp or more that says the type and that it changes it', () => {", 1],
    ["expect(b.text).toBe(word('upload.personChange')); expect(b.props.accessibilityLabel).toBe(word('upload.type.change'));", "expect(b.props.accessibilityLabel).toBe([word('upload.type.label'), word('upload.type.lab_report'), word('upload.suggested')].join(', ')); expect(b.props.accessibilityHint).toBe(word('upload.type.change'));", 1],
    ["inOrder(o, ['upload-person-line', 'upload-person-change', 'upload-type-chip', 'upload-type-change', 'upload-suggest', 'upload-name-banner', 'upload-kept-pages',", "inOrder(o, ['upload-kept-pages', 'upload-person-change', 'upload-person-line', 'upload-type-change', 'upload-type-chip', 'upload-suggest', 'upload-name-banner',", 1],
  ]],
];

const out = [];
const fail = (why) => { process.stderr.write(`${why}; nothing written\n`); process.exit(1); };
const count = (text, part) => text.split(part).length - 1;
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  const before = readFileSync(path, 'utf8');
  let text = before;
  const [first, second] = subs[0];
  if (before.includes(second) && (second.includes(first) || !before.includes(first))) { out.push([path, null, file]); continue; }
  for (const [a, b, n] of subs) {
    if (count(text, a) !== n) fail(`${file}: expected "${a}" ${n} times, found it ${count(text, a)} times`);
    text = text.split(a).join(b);
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (text === null) process.stdout.write(`already applied ${file}\n`);
  else if (check) process.stdout.write(`would change ${file}\n`);
  else { writeFileSync(path, text); process.stdout.write(`changed ${file}\n`); }
}
