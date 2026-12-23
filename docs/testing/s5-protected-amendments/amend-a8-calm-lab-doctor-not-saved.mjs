#!/usr/bin/env node
// Amendment to PROTECTED S5-A8 tests (qa-lead, 22 Dec 2026). THIS CHANGES AN EXPECTED VALUE: it is the team lead's decision D5 (security finding 5), not a defect of the build.
// TL decision D5: in Calm the suggested lab and doctor are never shown to the person, so they are NOT saved. Only what the person saw and confirmed is saved; lab and doctor can be added later in S5-B10 (edit details).
// Before: the Calm save of fx01 stored the suggested lab and doctor. After: the saved row has the type and the date, and lab and doctor are empty. Standard is unchanged (it shows and saves them).
// Files: e2e/web/STORY-011-metadata-confirm.spec.ts (the Calm save test) and e2e/mobile/STORY-011-suggestions.sh (the Calm row check), plus the comment of e2e/mobile/STORY-011-calm.yaml.
//   node docs/testing/s5-protected-amendments/amend-a8-calm-lab-doctor-not-saved.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a8-calm-lab-doctor-not-saved.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const edits = [
  ['e2e/web/STORY-011-metadata-confirm.spec.ts', "no type chip row, no lab, no doctor; and the lab and doctor are still saved'", "no type chip row, no lab, no doctor; and the lab and doctor, never shown, are not saved (TL decision D5)'"],
  ['e2e/web/STORY-011-metadata-confirm.spec.ts', "await save(page);\n    await expect.poll(rows).toEqual([{ profileId: w.patientA, type: e.type, date: e.date, lab: e.lab_name, doctor: e.doctor, status: 'ready' }]);\n  });\n\n  test('STORY-011 AC-6 Calm date:", "await save(page);\n    await expect.poll(rows).toEqual([{ profileId: w.patientA, type: e.type, date: e.date, lab: '', doctor: '', status: 'ready' }]);\n  });\n\n  test('STORY-011 AC-6 Calm date:"],
  ['e2e/mobile/STORY-011-suggestions.sh', 'seed seed-suggest-people-calm; flow STORY-011-calm fhr-a8-fx01.pdf\nexpect_row "$EXP_TYPE|$DATE_ISO|$EXP_LAB_RAW|$EXP_DOCTOR_RAW|$RAVI"', 'seed seed-suggest-people-calm; flow STORY-011-calm fhr-a8-fx01.pdf\nexpect_row "$EXP_TYPE|$DATE_ISO|||$RAVI" # Calm never shows the lab and doctor, so they are not saved (TL decision D5)'],
  ['e2e/mobile/STORY-011-calm.yaml', 'the lab and doctor are still saved (the driver reads the row).', 'the lab and doctor, never shown in Calm, are not saved (TL decision D5; the driver reads the row).'],
];
let bad = false;
const texts = new Map();
for (const [f, old] of edits) { const t = texts.get(f) ?? readFileSync(resolve(root, f), 'utf8'); const n = t.split(old).length - 1; if (n !== 1) { process.stderr.write(`${f}: expected the old text exactly once, found ${n}\n`); bad = true; } texts.set(f, t); }
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [f, old, neu] of edits) texts.set(f, texts.get(f).replace(old, () => neu));
for (const [f, t] of texts) writeFileSync(resolve(root, f), t);
process.stdout.write(`amended ${[...texts.keys()].join(', ')}\n`);
