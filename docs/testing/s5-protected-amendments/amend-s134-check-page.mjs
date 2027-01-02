#!/usr/bin/env node
// Amendment for STORY-134 (Android: check a whole report on one page) and for the short disclaimer. Left unapplied; the team lead applies it with the code of STORY-134, AFTER amend-s129, amend-s130, amend-s132-new-look and
// amend-s132-flows.
// CHANGED ASSERTIONS, so the qa-lead has to agree. What changes, and where it is checked now:
//   1. STORY-014, VR-4 (a row that could not be read): the same form as on the web since STORY-127 and as on the page that checks a report. The printed name, value, unit and range stand in four fields; a test of the list can be
//      chosen instead. The value has its sign with it and may be a word ("<0.5", "Nil"), so the keyboard has letters. The title says what is missing. More in STORY-134.check-page ("the screen of a row that needs something").
//   2. STORY-090, STORY-073: the footer has the 12 words that compliance approved on 1 January 2027, and "Read more", which opens "About and disclaimer" (STORY-134.read-more). Doctor Mode keeps the whole text.
//   3. STORY-057: "Read more" is a second control on a report.
// The Maestro flows of STORY-013, STORY-014 and STORY-120 need steps too (the page comes before the screens with one value each); they are listed in the hand-over of STORY-134 and are not in here.
//
//   node docs/testing/s5-protected-amendments/amend-s134-check-page.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s134-check-page.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

// [file, [[old, new, how often the old text is in the file]]]; applied in order
const PLAN = [
  ['apps/mobile/test/STORY-014.review-fields.test.tsx', [
    ['the test name field, the value field with a decimal keyboard and no autofill, Save value and Skip; the test list is searchable (not a free-text unit)', 'the fields for name, value, unit and range, none offered to an autofill service, the value with letters ("Nil", "<0.5"), Save value and Skip', 1],
    ["for (const id of ['unreadable-test', 'unreadable-value']) {", "for (const id of ['unreadable-name', 'unreadable-value', 'unreadable-unit', 'unreadable-range']) {", 1],
    ["expect(['decimal-pad', 'numeric']).toContain(els.find((e) => e.id === 'unreadable-value')!.props.keyboardType);", "expect(els.find((e) => e.id === 'unreadable-value')!.props.keyboardType).toBe('default');", 1],
  ]],
  ['apps/mobile/test/STORY-014.value-review.test.tsx', [
    ['the title, the line, a combobox for the test, a numeric value, a unit list that follows the chosen test (empty until one is chosen), Save value, Skip and a More menu; no range fields', 'the title says what is missing; the name, value, unit and range of the paper, no unit to choose before a test of the list is, Save value, Skip and a More menu; no fields for a low and a high limit', 1],
    ["toBe('Unreadable row'); expect(text(byId(html, 'unreadable-line'))).toBe('Type it in from the paper.');", "toBe('We could not read this row');", 1],
    // the two lines of the qa-lead (2 Jan 2027): a Viewer gets none of the new fields, and the ids of units are looked for as they are (STORY-134.choose-test has the units after a test is chosen)
    ["for (const id of ['unreadable-test', 'unreadable-value', 'unreadable-unit', 'unreadable-save', 'unreadable-skip', 'unreadable-more'])", "for (const id of ['unreadable-keep', 'unreadable-choose', 'unreadable-name', 'unreadable-test', 'unreadable-value', 'unreadable-unit', 'unreadable-range', 'unreadable-save', 'unreadable-skip', 'unreadable-more'])", 1],
    [".startsWith('unreadable-unit-option-')", ".startsWith('unreadable-unit-')", 1],
    ["const test = byId(html, 'unreadable-test')!;", "const test = byId(html, 'unreadable-name')!;", 1],
    ["'review-crop', 'unreadable-line', 'unreadable-test', 'unreadable-value', 'unreadable-unit', 'unreadable-save']", "'review-crop', 'unreadable-name', 'unreadable-value', 'unreadable-unit', 'unreadable-range', 'unreadable-save']", 1],
  ]],
  ['apps/mobile/test/STORY-057.document-uploader.test.tsx', [
    ['the only control on the screen is Back; no thumbnails', 'the only controls on the screen are Back and the "Read more" of the disclaimer; no thumbnails', 1],
    ["toEqual(['report-back']);", "toEqual(['report-back', 'disclaimer-more']);", 1],
  ]],
  ['apps/mobile/test/STORY-073.calm-shell.test.tsx', [
    ["toBe(createI18n({ locale: 'en-IN' }).t('disclaimer.footer'));", "toBe(['look.disclaimer', 'look.readMore'].map((k) => createI18n({ locale: 'en-IN' }).t(k)).join(' '));", 1],
    ["const buttons = all(html, (e) => e.tag === 'button');\n      expect(buttons.map(text), tab).toEqual(['Try again']);", "const buttons = all(html, (e) => e.tag === 'button' && e.attrs['data-testid'] !== 'disclaimer-more'); // \"Read more\" is a link of the footer\n      expect(buttons.map(text), tab).toEqual(['Try again']);", 1],
  ]],
  ['apps/mobile/test/STORY-090.disclaimer-footer.test.tsx', [
    ["return { Text: rec('p'), View: rec('div'),", "return { Text: rec('p'), View: rec('div'), Pressable: rec('a'),", 1],
    ["const render = (el: React.ReactElement) =>", "const look = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/look.json'), 'utf8')) as { look: { disclaimer: string; readMore: string } }).look;\n/** Standard and Calm: the short words of compliance (1 January 2027), and \"Read more\". Doctor Mode: all of it. */\nconst short = [look.disclaimer, look.readMore].join(' ');\nconst render = (el: React.ReactElement) =>", 1],
    ['whose content is the text of disclaimer.json', 'whose content is the short text of look.json with "Read more"; it still says what it is not, and to ask a doctor', 1],
    ["    expect(footer(html).text).toBe(wording);\n", "    expect(footer(html).text).toBe(short);\n    for (const re of [/not a medical device/i, /consult a doctor/i]) expect(short).toMatch(re);\n", 1],
    ['it is plain text for TalkBack: not a header, not a button, no label that replaces the words, not hidden from the accessibility tree', 'its words are plain text; they lie in one link, whose name is the words and where "Read more" leads', 1],
    ["    expect(props.accessibilityElementsHidden).not.toBe(true);\n", "    expect(props.accessibilityElementsHidden).not.toBe(true);\n    const link = JSON.parse(decode(/<a data-testid=\"disclaimer-more\" data-props=\"([^\"]*)\">/.exec(render(<DisclaimerFooter />))![1]!)) as Record<string, unknown>;\n    expect([link['accessibilityRole'], link['accessibilityLabel']]).toEqual(['link', `${look.disclaimer} Read more about this app`]);\n", 1],
    ['Calm Mode and Doctor Mode draw the same words', 'Calm Mode draws the same words, and Doctor Mode the whole text, with no link', 1],
    ["    for (const mode of ['calm', 'doctor'] as const) expect(footer(render(<DisclaimerFooter mode={mode} />)).text, mode).toBe(wording);\n", "    expect(footer(render(<DisclaimerFooter mode=\"calm\" />)).text).toBe(short);\n    expect(footer(render(<DisclaimerFooter mode=\"doctor\" />)).text).toBe(wording);\n    expect(render(<DisclaimerFooter mode=\"doctor\" />)).not.toContain('disclaimer-more');\n", 1],
  ]],
];

const out = [];
for (const [file, subs] of PLAN) {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  // a file is done when the new text of its first change is there and the old one is not
  if (!text.includes(subs[0][0]) && text.includes(subs[0][1])) { out.push([path, null, file]); continue; }
  for (const [from, to, times] of subs) {
    const found = text.split(from).length - 1;
    if (found !== times) { process.stderr.write(`${file}: expected ${JSON.stringify(from.slice(0, 90))} ${times} times, found it ${found} times\n`); process.exit(1); }
    text = text.split(from).join(to);
  }
  out.push([path, text, file]);
}
for (const [path, text, file] of out) {
  if (text !== null && !check) writeFileSync(path, text);
  process.stdout.write(`${text === null ? 'already applied' : check ? 'would change' : 'changed'} ${file}\n`);
}
