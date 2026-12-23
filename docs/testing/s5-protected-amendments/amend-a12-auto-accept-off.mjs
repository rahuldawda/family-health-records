#!/usr/bin/env node
// Changes the qa-lead's and the protected pgTAP, web and Android tests for S5-A12 (STORY-108). NEEDS THE QA-LEAD.
// Why: (1) both auto-accept switches ship off; (2) only a lab report's values stay auto_accepted (security M-C), and the shared pgTAP documents have no type.
//  (3) `source_summary` is no longer taken from a client (security L-b): ONE ASSERTION CHANGES in STORY-013_auto_accept_floor (the client's key is gone, the server's reason stays).
//  pgTAP otherwise: SETUP ONLY. STORY-108_values_gate turns the switch on in its transaction and types its document; STORY-013_auto_accept_floor types its document.
//  Unit (qa-lead's saved-screen helper and Android job test): SETUP ONLY, the device switch is passed as on, no assertion changes.
//  Web and Android e2e: what a person sees now FOLLOWS the device switch in packages/core/src/extraction/thresholds.json (`autoAcceptOn`), so turning it on brings the old assertions back unchanged.
// Each old text is found exactly once or nothing is written.
//
//   node docs/testing/s5-protected-amendments/amend-a12-auto-accept-off.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-auto-accept-off.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const GATE = 'backend/supabase/tests/STORY-108_values_gate.test.sql';
const FLOOR = 'backend/supabase/tests/STORY-013_auto_accept_floor.test.sql';
const WEB = 'e2e/web/STORY-108-save-values.spec.ts';
const SH = 'e2e/mobile/STORY-108-save-values.sh';
const YAML = 'e2e/mobile/STORY-108-save-values.yaml';
const HELPER = 'packages/core/test/helpers/saved-screen-job.ts';
const MOBILE = 'apps/mobile/test/STORY-108.save-values.test.ts';
const INT = 'backend/supabase/functions/tests/STORY-108.save-values.int.test.ts';
const SCREENS = ['apps/web/test/STORY-108.saved-screen.test.tsx', 'apps/mobile/test/STORY-108.saved-screen.test.tsx'];
const TYPE = "update public.documents set doc_type = 'lab_report' where id = '00000000-0000-0000-0000-0000000000d3';\n";
const edits = [
  { file: FLOOR, old: `'{"k": 1, "auto_accept_downgrade": "low_confidence"}', 'STORY-013 AC6 the reason is added to the client''s summary, which keeps its keys');`, neu: `'{"auto_accept_downgrade": "low_confidence"}', 'STORY-013 AC6 only the server''s reason is stored: a client''s summary is not taken (S5-A12 L-b)');` },
  { file: INT, old: "import { prepareUpload, type UploadPorts } from '../../../../packages/core/src/extraction/upload-job.ts';\n", neu: "import { prepareUpload, type UploadPorts } from '../../../../packages/core/src/extraction/upload-job.ts';\nimport { shippedThresholds } from '../../../../packages/core/src/extraction/route.ts';\n" },
  { file: INT, old: '    limits: { maxUploadBytes: null },\n', neu: '    limits: { maxUploadBytes: null },\n    thresholds: { ...shippedThresholds, autoAcceptOn: true },\n' },
  { file: HELPER, old: "import type { ValueRow } from '../../src/extraction/values.ts';\n", neu: "import type { ValueRow } from '../../src/extraction/values.ts';\nimport { shippedThresholds } from '../../src/extraction/route.ts';\n" },
  { file: HELPER, old: '    limits: { maxUploadBytes: null },\n', neu: '    limits: { maxUploadBytes: null },\n    thresholds: { ...shippedThresholds, autoAcceptOn: true },\n' },
  { file: MOBILE, old: "import { phoneUpload, type PhoneDeps } from '../src/upload/ports.ts';\n", neu: "import { phoneUpload, type PhoneDeps } from '../src/upload/ports.ts';\nimport { shippedThresholds } from '../../../packages/core/src/extraction/route.ts';\n" },
  { file: MOBILE, old: 'phoneUpload(deps).ports);', neu: '{ ...phoneUpload(deps).ports, thresholds: { ...shippedThresholds, autoAcceptOn: true } });' },
  { file: GATE, old: '\\ir fixtures/rls_documents.psql\n', neu: `\\ir fixtures/rls_documents.psql\n-- the server switch ships off and only a lab report auto-accepts: both are set up inside this transaction\nupdate app.settings set auto_accept_enabled = true;\n${TYPE}` },
  { file: FLOOR, old: '-- one signed-in statement as the owner: its result, or the SQLSTATE\n', neu: `-- only a lab report's values stay accepted (20261222095000)\n${TYPE}-- one signed-in statement as the owner: its result, or the SQLSTATE\n` },

  // web: AC-1 and AC-4 (AC-5 and AC-10/11 hold with the switch either way)
  { file: WEB, old: "const FIXTURE = resolve(import.meta.dirname, '../../fixtures/reports/fx13-flags-and-inequalities-digital');\n",
    neu: "const FIXTURE = resolve(import.meta.dirname, '../../fixtures/reports/fx13-flags-and-inequalities-digital');\n// the device's auto-accept switch as shipped\nconst AUTO = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../packages/core/src/extraction/thresholds.json'), 'utf8')) as { autoAcceptOn?: boolean }).autoAcceptOn !== false;\n" },
  { file: WEB, old: "  expect(accepted, 'fx13 has values the app is sure of').toBeGreaterThan(0); expect(waiting,", neu: "  if (AUTO) expect(accepted, 'fx13 has values the app is sure of').toBeGreaterThan(0); else expect(accepted, 'auto-accept is off').toBe(0);\n  expect(waiting," },
  { file: WEB, old: "  await expect(T(page, 'upload-values-trends')).toContainText(`${accepted} of them`);\n", neu: "  if (AUTO) await expect(T(page, 'upload-values-trends')).toContainText(`${accepted} of them`); else await expect(T(page, 'upload-values-trends')).toHaveCount(0);\n" },
  { file: WEB, old: "  const sure = rows.find((r) => r.status === 'auto_accepted')!; const wait = rows.find((r) => r.status === 'pending')!;\n  expect(sure && wait, 'the synthetic report has one of each').toBeTruthy();\n",
    neu: "  const sure = rows.find((r) => r.status === 'auto_accepted'); const wait = rows.find((r) => r.status === 'pending')!;\n  expect(!!sure, 'one the app is sure of, only when auto-accept is on').toBe(AUTO);\n  expect(wait, 'and one that waits').toBeTruthy();\n" },
  { file: WEB, old: '  const inTrends = async (row: typeof sure) => {\n', neu: '  const inTrends = async (row: typeof wait) => {\n' },
  { file: WEB, old: "  await page.goto(`/reports/${sure.documentId}`);\n  await expect(T(page, 'report-values-line')).toContainText(String(rows.filter((r) => r.status === 'auto_accepted').length));\n  await inTrends(sure);\n",
    neu: "  if (sure) {\n    await page.goto(`/reports/${sure.documentId}`);\n    await expect(T(page, 'report-values-line')).toContainText(String(rows.filter((r) => r.status === 'auto_accepted').length));\n    await inTrends(sure);\n  }\n" },

  // Android driver: the stored rows follow the device switch
  { file: SH, old: "check_rows() { # $1: the person\n",
    neu: "# the device's auto-accept switch as shipped: off, every value waits\nSURE=$(node -e \"process.stdout.write(require('./packages/core/src/extraction/thresholds.json').autoAcceptOn === false ? 'pending' : 'auto_accepted')\")\n\ncheck_rows() { # $1: the person\n" },
  { file: SH, old: "VLDL_C,33.6,auto_accepted,1,2026-03-14'\n", neu: "VLDL_C,33.6,auto_accepted,1,2026-03-14'\n  [ \"$SURE\" = auto_accepted ] || want=$(printf '%s\\n' \"$want\" | sed 's/,auto_accepted,/,pending,/')\n" },
  { file: SH, old: '-e FILE="$FILE"\n', neu: '-e FILE="$FILE" -e AUTO="$SURE"\n' },

  // Android flow: the two "in Trends" blocks and the waiting count follow AUTO
  { file: YAML, old: `- scrollUntilVisible:
    element:
      id: upload-values-trends
    direction: DOWN
    timeout: 20000
- assertVisible:
    id: upload-values-trends
    text: "5 of them are in Trends, marked \\"Unverified\\"\\\\. Compare them with your own copy\\\\."
- scrollUntilVisible:
    element:
      id: upload-values-waiting
    direction: DOWN
    timeout: 20000
- assertVisible:
    id: upload-values-waiting
    text: "1 value is waiting to be checked\\\\. It shows in Trends only after it is checked\\\\."
`, neu: `- runFlow:
    when:
      true: \${AUTO == 'auto_accepted'}
    commands:
      - scrollUntilVisible:
          element:
            id: upload-values-trends
          direction: DOWN
          timeout: 20000
      - assertVisible:
          id: upload-values-trends
          text: "5 of them are in Trends, marked \\"Unverified\\"\\\\. Compare them with your own copy\\\\."
      - scrollUntilVisible:
          element:
            id: upload-values-waiting
          direction: DOWN
          timeout: 20000
      - assertVisible:
          id: upload-values-waiting
          text: "1 value is waiting to be checked\\\\. It shows in Trends only after it is checked\\\\."
- runFlow:
    when:
      true: \${AUTO != 'auto_accepted'}
    commands:
      - scrollUntilVisible:
          element:
            id: upload-values-waiting
          direction: DOWN
          timeout: 20000
      - assertVisible:
          id: upload-values-waiting
          text: "6 values are waiting to be checked\\\\..*"
      - assertNotVisible:
          id: upload-values-trends
` },
  { file: YAML, old: `- runFlow:
    file: subflows/open-trends.yaml
- scrollUntilVisible:
    element:
      id: trends-row-CHOL_TOTAL
    direction: DOWN
    timeout: 20000
- assertVisible:
    id: trends-row-CHOL_TOTAL
    text: "(?s).*212.*Unverified.*"
`, neu: `- runFlow:
    when:
      true: \${AUTO == 'auto_accepted'}
    commands:
      - runFlow:
          file: subflows/open-trends.yaml
      - scrollUntilVisible:
          element:
            id: trends-row-CHOL_TOTAL
          direction: DOWN
          timeout: 20000
      - assertVisible:
          id: trends-row-CHOL_TOTAL
          text: "(?s).*212.*Unverified.*"
` },
];

// the two saved-screen tests wrap readLayouts: the wrapper must pass the thresholds on, or the helper's switch is lost (setup only)
for (const file of SCREENS) edits.push({ file, old: 'readLayouts: async (l: Parameters<typeof real.readLayouts>[0]) => { const r = await real.readLayouts(l);', neu: 'readLayouts: async (...a: Parameters<typeof real.readLayouts>) => { const r = await real.readLayouts(...a);' });

const texts = new Map();
for (const e of edits) {
  const text = texts.get(e.file) ?? readFileSync(resolve(root, e.file), 'utf8');
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: expected the old text exactly once, found ${n} (${e.old.slice(0, 60)}). Nothing was changed.\n`); process.exit(1); }
  texts.set(e.file, text.replace(e.old, () => e.neu));
}
if (check) { process.stdout.write(`ok: ${edits.length} old texts found exactly once\n`); process.exit(0); }
for (const [file, text] of texts) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${texts.size} files (${edits.length} edits)\n`);
