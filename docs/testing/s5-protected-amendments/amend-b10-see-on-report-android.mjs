#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (qa-lead, 23 Dec 2026): S5-B10 is v1 (team lead decision), so STORY-026-trend-chart.yaml no longer asserts that "See on report" is absent: it asserts the
// button in the point details, that it opens the report page (title and report line) and that Back returns to the details. Goes with the ANDROID S5-B10 PR; it fails without that code.
// UNRUN: no emulator in a cloud session. The first CI run is its first run; read it at 320x640, 200% font and Calm before then.
//
//   node docs/testing/s5-protected-amendments/amend-b10-see-on-report-android.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b10-see-on-report-android.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-026-trend-chart.yaml';
const from = "# v1 (OD-026): the report page is not built, so there is no button that would lead nowhere\n- assertNotVisible:\n    text: \"See on report\"\n";
const to = "# S5-B10 (STORY-015 AC3): each live value has \"See on report\". It opens that report's page and Back returns to the details. These seeded reports have one page and no stored file, so the\n# title and the report line are checked here (the picture and the framed row: e2e/mobile/STORY-015-source-link.yaml). Both values are of 14 Mar 2026, so either button gives the same words.\n- scrollUntilVisible:\n    element:\n      id: \"trend-see-.*\"\n    direction: UP\n    timeout: 15000\n- assertVisible:\n    id: \"trend-see-.*\"\n    text: \"See on report.*\"\n- tapOn:\n    id: \"trend-see-.*\"\n    index: 0\n- extendedWaitUntil:\n    visible:\n      id: report-page-title\n    timeout: 30000\n- assertVisible:\n    id: report-page-title\n    text: \"Page 1 of 1\"\n- extendedWaitUntil:\n    visible:\n      id: report-page-report\n    timeout: 30000\n- assertVisible:\n    id: report-page-report\n    text: \"Lab report, 14 Mar 2026\\\\. For Olive Owner.*\"\n- tapOn:\n    id: report-page-back\n- extendedWaitUntil:\n    visible:\n      id: trend-details\n    timeout: 15000\n";
const src = readFileSync(resolve(root, file), 'utf8');
const n = src.split(from).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), src.replace(from, () => to));
process.stdout.write(`amended ${file}\n`);
