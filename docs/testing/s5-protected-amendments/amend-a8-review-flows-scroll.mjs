#!/usr/bin/env node
// Amendment to SEVEN PROTECTED Maestro flows (androidqa, 23 Dec 2026), S5-A8, fast path (scroll only; the qa-lead to note): an audit of the STORY-011-* flows against UploadReview.tsx before CI reaches them. The
// review step is a ScrollView above a pinned Save/Cancel footer; on the 320x640 CI screen (and more at 200 % font) only about 430 dp of it show, and Maestro does not count a clipped element as visible. Order of
// the content: Standard = title, person line, type block, date, lab, doctor, name banner, review lines, offline reason, save reason; Calm = title, person line, name banner, type question (nine rows, then the
// suggested chip), date, review lines, offline reason, save reason. A `scrollUntilVisible` is added (22 sites) where a flow reads or taps an element that is off the screen at that point, either further down than
// where the flow last scrolled, or ABOVE it (the existing subflows/scroll-to.yaml scrolls DOWN only, so going back up needs UP). It returns at once for an element already visible. No assertion, tap or value changes.
//   calm-empty 5, calm 2, date-error 3, name-banner 4, name-change 3, offline 4, metadata-confirm 1.
// Not touched, confident they need nothing: STORY-011-empty, STORY-011-photo-empty, STORY-011-metadata-cancel, STORY-011-font-scale (each only reads what is on the first screen or scrolls forward, DOWN, with
// the existing subflow, then uses the pinned Save or Cancel). One risk this cannot fix: calm-empty asserts `upload-type-question`, a container of nine rows taller than the visible area, which can never be
// fully on screen; if CI shows it failing, the assertion must change (an expected-value change for the qa-lead), not the scroll.
//
//   node docs/testing/s5-protected-amendments/amend-a8-review-flows-scroll.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-review-flows-scroll.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const sc = (id, dir) => `- scrollUntilVisible:\n    element:\n      id: ${id}\n    direction: ${dir}\n    timeout: 15000\n`;
const a = (id, extra = '') => `- assertVisible:\n    id: ${id}\n${extra}`;
const t = (id) => `- tapOn:\n    id: ${id}\n`;
const dir = 'e2e/mobile/';

const edits = [
  // calm-empty: the nine rows, the chip and the date block are far apart; the bill row is above the date block
  [`${dir}STORY-011-calm-empty.yaml`, a('upload-type-option-other', '    checked: true\n'), sc('upload-type-option-other', 'DOWN') + a('upload-type-option-other', '    checked: true\n')],
  [`${dir}STORY-011-calm-empty.yaml`, a('upload-type-suggested', '    text: ${SUGGESTED}\n') + a('upload-date-line', '    text: ${DATE_NOT_FOUND}\n') + a('upload-date-choose'),
    sc('upload-type-suggested', 'DOWN') + a('upload-type-suggested', '    text: ${SUGGESTED}\n') + sc('upload-date-line', 'DOWN') + a('upload-date-line', '    text: ${DATE_NOT_FOUND}\n') + sc('upload-date-choose', 'DOWN') + a('upload-date-choose')],
  [`${dir}STORY-011-calm-empty.yaml`, t('upload-type-option-bill'), sc('upload-type-option-bill', 'UP') + t('upload-type-option-bill')],
  // calm: the date change button is below the name banner; the keep button is above it again
  [`${dir}STORY-011-calm.yaml`, a('upload-date-line', '    text: ${CALM_DATE_RE}\n'), sc('upload-date-change', 'DOWN') + a('upload-date-line', '    text: ${CALM_DATE_RE}\n')],
  [`${dir}STORY-011-calm.yaml`, t('upload-name-keep'), sc('upload-name-keep', 'UP') + t('upload-name-keep')],
  // date-error: the error is under the date field, the reason at the very end, and the date field above it again
  [`${dir}STORY-011-date-error.yaml`, '- extendedWaitUntil:\n    visible:\n      id: upload-date-error\n', sc('upload-date-error', 'DOWN') + '- extendedWaitUntil:\n    visible:\n      id: upload-date-error\n'],
  [`${dir}STORY-011-date-error.yaml`, a('upload-save-reason', '    text: ${DATE_REASON}\n') + t('upload-date'), sc('upload-save-reason', 'DOWN') + a('upload-save-reason', '    text: ${DATE_REASON}\n') + sc('upload-date', 'UP') + t('upload-date')],
  // name-banner: the reason is below the banner; Back at the top for the title and the person line, down again for the banner
  [`${dir}STORY-011-name-banner.yaml`, a('upload-save-reason', '    text: ${NAME_ANSWER}\n'), sc('upload-save-reason', 'DOWN') + a('upload-save-reason', '    text: ${NAME_ANSWER}\n')],
  [`${dir}STORY-011-name-banner.yaml`, t('upload-save') + a('upload-review-title') + a('upload-name-banner'), t('upload-save') + sc('upload-review-title', 'UP') + a('upload-review-title') + sc('upload-name-banner', 'DOWN') + a('upload-name-banner')],
  [`${dir}STORY-011-name-banner.yaml`, '    text: ${KEPT}\n- assertNotVisible:\n    id: upload-name-banner\n- assertNotVisible:\n    id: upload-save-reason\n' + a('upload-person-line', '    text: ${LINE_RAVI}\n'),
    '    text: ${KEPT}\n- assertNotVisible:\n    id: upload-name-banner\n- assertNotVisible:\n    id: upload-save-reason\n' + sc('upload-person-line', 'UP') + a('upload-person-line', '    text: ${LINE_RAVI}\n')],
  // name-change: the people sheet is a ScrollView too; the person line is at the top again afterwards
  [`${dir}STORY-011-name-change.yaml`, t('upload-person-${PATIENT_A}') + t('upload-continue'), sc('upload-person-${PATIENT_A}', 'DOWN') + t('upload-person-${PATIENT_A}') + sc('upload-continue', 'DOWN') + t('upload-continue')],
  [`${dir}STORY-011-name-change.yaml`, a('upload-person-line', '    text: ${LINE_A}\n'), sc('upload-person-line', 'UP') + a('upload-person-line', '    text: ${LINE_A}\n')],
  // offline: the offline reason and the save reason are at the end, the lab field is above them (the existing subflow scrolls DOWN only)
  [`${dir}STORY-011-offline.yaml`, '- extendedWaitUntil:\n    visible:\n      id: upload-offline-reason\n', sc('upload-offline-reason', 'DOWN') + '- extendedWaitUntil:\n    visible:\n      id: upload-offline-reason\n'],
  [`${dir}STORY-011-offline.yaml`, a('upload-save-reason', '    text: ${NAME_ANSWER}\n') + '- runFlow:\n    file: subflows/scroll-to.yaml\n    env:\n      ID: upload-lab\n',
    sc('upload-save-reason', 'DOWN') + a('upload-save-reason', '    text: ${NAME_ANSWER}\n') + sc('upload-lab', 'UP') + '- runFlow:\n    file: subflows/scroll-to.yaml\n    env:\n      ID: upload-lab\n'],
  [`${dir}STORY-011-offline.yaml`, '- extendedWaitUntil:\n    notVisible:\n      id: upload-offline-reason\n    timeout: 30000\n' + a('upload-save-reason', '    text: ${NAME_ANSWER}\n'),
    '- extendedWaitUntil:\n    notVisible:\n      id: upload-offline-reason\n    timeout: 30000\n' + sc('upload-save-reason', 'DOWN') + a('upload-save-reason', '    text: ${NAME_ANSWER}\n')],
  // metadata-confirm: after the doctor field, the date field is the farthest above
  [`${dir}STORY-011-metadata-confirm.yaml`, '- inputText: ${EDITED_DOCTOR}\n- hideKeyboard\n- assertNotVisible:\n    id: upload-doctor-suggested\n' + t('upload-date'),
    '- inputText: ${EDITED_DOCTOR}\n- hideKeyboard\n- assertNotVisible:\n    id: upload-doctor-suggested\n' + sc('upload-date', 'UP') + t('upload-date')],
];

const files = new Map();
const problems = [];
for (const [file, old] of edits) {
  if (!files.has(file)) files.set(file, readFileSync(resolve(root, file), 'utf8'));
  const n = files.get(file).split(old).length - 1;
  if (n !== 1) problems.push(`${file}: expected the old text exactly once, found ${n}: ${old.split('\n').slice(0, 2).join(' ').trim()}`);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once (${edits.length} edits, ${edits.reduce((n, [, , neu]) => n + (neu.match(/scrollUntilVisible/g) || []).length, 0)} scrolls)\n`); process.exit(0); }
for (const [file, old, neu] of edits) files.set(file, files.get(file).replace(old, () => neu));
for (const [file, text] of files) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${[...files.keys()].join(', ')}\n`);
