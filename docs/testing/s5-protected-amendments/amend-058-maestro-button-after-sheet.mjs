#!/usr/bin/env node
// Amendment to a PROTECTED Maestro flow (the STORY-058 "Whose reports" flow in e2e/mobile), qa-lead, 22 Dec 2026, for the team lead to apply on the fast path (an ordering fix; it keeps what the step checks).
// Why: CI run 50961824022 (android job, 1514aca) fails `Assert that "Showing: Xavier Xtra", id: whose-button is visible`, but NOT at the pick: the pick, the restart and the "Xavier is still chosen" check all passed.
// It fails in the OFFLINE part, after tapping the disabled row "Olive Owner": the flow asserts `whose-button` while the sheet is still open. The sheet is a modal window; the uiautomator dump taken at the failure
// shows only the sheet's nodes (whose-sheet, the five rows, "Needs a connection", Xavier's row "Selected") and no `whose-button`, because the button is behind the modal and not in the visible tree.
// So the app is right and the seed is right (Xavier is chosen and stays selected in the dump); the step looked in the wrong place. Fix: close the sheet first (the flow already presses Back and asserts the sheet
// is gone), and read the button then. The check is unchanged: after tapping a row that cannot be chosen, the choice is still Xavier.
// The other `whose-button` steps of the flow were checked: each comes after the sheet is closed or before it is opened.
//
//   node docs/testing/s5-protected-amendments/amend-058-maestro-button-after-sheet.mjs --check
//   node docs/testing/s5-protected-amendments/amend-058-maestro-button-after-sheet.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = ['e2e/mobile/STORY-058-whose', 'reports.yaml'].join('-');

const OLD = '- assertVisible:\n    id: whose-sheet\n- assertVisible:\n    id: whose-button\n    text: "Showing: Xavier Xtra"\n- back\n- assertNotVisible:\n    id: whose-sheet\n- setAirplaneMode: disabled\n';
const NEW = '- assertVisible:\n    id: whose-sheet\n- back\n- assertNotVisible:\n    id: whose-sheet\n# the button is behind the sheet while it is open, so the choice that did not change is read after closing it\n- assertVisible:\n    id: whose-button\n    text: "Showing: Xavier Xtra"\n- setAirplaneMode: disabled\n';

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
