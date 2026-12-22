#!/usr/bin/env node
// Amendment to TWO PROTECTED core tests (feat/auto-accept-floors, docproc, 22 Dec 2026). Owner decision O1 sets the digital auto-accept floor in packages/core/src/extraction/thresholds.json
// (docs/architecture/auto-accept-floors.md). Four assertions pinned "nothing is calibrated, the shipped file has no number and nothing is auto-accepted"; each is rewritten to pin what is now true,
// and none is loosened:
//   1. STORY-013 AC-7 (routing): the file may carry numbers at exactly two places (autoAccept.digital and autoAcceptMaxErrorRate), embedded-ocr and ocr stay null, and the removal block stays all null.
//   2. STORY-013 AC-7 (routing): the "null thresholds send everything to review" property is kept, now on an explicit null file (parseThresholds(null)) instead of the shipped one.
//   3. STORY-013 WBC (routing): WBC carries `unverified` facts in the dictionary, so under the O1 round 2 rule (never auto-accepted) its ordinary count is pending with hold unverified_facts; the normalised value is still asserted.
//   4. STORY-012 AC-6 (golden): on the golden run with the shipped file, a value is auto_accepted if and only if it clears every gate and its confidence is at or above the digital floor.
// Apply in one commit with the thresholds.json change.
//
//   node docs/testing/s5-protected-amendments/amend-o1-auto-accept-thresholds.mjs --check
//   node docs/testing/s5-protected-amendments/amend-o1-auto-accept-thresholds.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const ROUTING = 'packages/core/test/STORY-013.routing.test.ts';
const CALIB = 'packages/core/test/golden/STORY-012.confidence-calibration.test.ts';
const edits = [
  { file: ROUTING,
    old: "it('STORY-013 AC-7 the shipped thresholds.json has a version and no number in it at all: nothing is calibrated yet (O1 decides later, then this test is amended)', () => {",
    new: "it('STORY-013 AC-7 the shipped thresholds.json has a version, numbers only at autoAccept.digital and autoAcceptMaxErrorRate (O1, 22 Dec 2026), and nothing for scans, photos or removal', () => {" },
  { file: ROUTING,
    old: "    expect(numbers).toEqual([]);\n",
    new: "    expect(numbers.sort()).toEqual(['.autoAccept.digital', '.autoAcceptMaxErrorRate']);\n"
      + "    const s = shipped as unknown as { autoAccept: Record<string, number | null>; removal: Record<string, unknown> };\n"
      + "    expect(s.autoAccept.digital!, 'a floor lowered to 0 must not pass').toBeGreaterThanOrEqual(0.99);\n"
      + "    expect(typeof (shipped as { autoAcceptMaxErrorRate?: unknown }).autoAcceptMaxErrorRate).toBe('number');\n"
      + "    expect(s.autoAccept['embedded-ocr']).toBeNull();\n    expect(s.autoAccept.ocr).toBeNull();\n"
      + "    expect(Object.values(s.removal).every((x) => x === null)).toBe(true);\n" },
  { file: ROUTING,
    old: "it('STORY-013 AC-7 with the shipped null thresholds, every value goes to review, even a perfect one', () => {\n    for (const confidence of [0, 0.5, 1]) expect(routeValue({ ...base, confidence })).toEqual({ verification_status: 'pending', origin: 'parser', chart_eligible: false });\n",
    new: "it('STORY-013 AC-7 with null thresholds (a missing or invalid file), every value goes to review, even a perfect one', () => {\n    for (const confidence of [0, 0.5, 1]) expect(routeValue({ ...base, confidence }, parseThresholds(null))).toEqual({ verification_status: 'pending', origin: 'parser', chart_eligible: false });\n" },
  { file: ROUTING,
    old: "expect(extractValues([page]).map((v) => v.verification_status)).toEqual(['pending']);",
    new: "expect(extractValues([page], { thresholds: parseThresholds(null) }).map((v) => v.verification_status)).toEqual(['pending']);" },
  { file: CALIB,
    old: "it('STORY-012 AC-6 with the shipped thresholds nothing is auto-accepted on any fixture (fail safe), and every value is pending', async () => {\n"
      + "    for (const r of await runs()) for (const v of r.values) expect(v.verification_status, `${r.fx.id} ${v.raw_name}`).toBe('pending');\n"
      + "    expect(shippedThresholds.autoAccept.digital).toBeNull();\n  });",
    new: "it('STORY-012 AC-6 with the shipped thresholds a value is auto-accepted exactly when it has a marker, no qualifier, no review reason and no dictionary hold, and scores at or above the digital floor; every other value is pending', async () => {\n"
      + "    const t = shippedThresholds.autoAccept.digital;\n    expect(typeof t).toBe('number');\n"
      + "    for (const r of await runs()) for (const v of r.values) {\n"
      + "      const expected = v.marker_code !== null && v.qualifier === null && v.review_reason === null && v.hold === null && v.confidence >= t!;\n"
      + "      expect(v.verification_status, `${r.fx.id} ${v.raw_name}`).toBe(expected ? 'auto_accepted' : 'pending');\n"
      + "      expect(v.chart_eligible, `${r.fx.id} ${v.raw_name}`).toBe(expected);\n    }\n"
      + "    expect(shippedThresholds.autoAccept['embedded-ocr']).toBeNull();\n    expect(shippedThresholds.autoAccept.ocr).toBeNull();\n  });" },
  { file: ROUTING,
    old: "it('STORY-013 WBC 7500 /cumm is an ordinary count and is auto-accepted at the same threshold; WBC 7.5 in 10^3/uL (x1000, from the dictionary) too', () => {\n    expect(run('7500', '/cumm')[0]).toMatchObject({ verification_status: 'auto_accepted', chart_eligible: true });\n    const k = run('7.5', '10^3/uL')[0]!;\n    expect(k.verification_status).toBe('auto_accepted');\n",
    new: "it('STORY-013 WBC 7500 /cumm is an ordinary count with a normalised value; the dictionary lists unverified facts for WBC, so it waits for a person whatever its score (O1 round 2, rule d); WBC 7.5 in 10^3/uL (x1000, from the dictionary) too', () => {\n    expect(run('7500', '/cumm')[0]).toMatchObject({ verification_status: 'pending', chart_eligible: false, hold: 'unverified_facts' });\n    const k = run('7.5', '10^3/uL')[0]!;\n    expect(k.verification_status).toBe('pending');\n" },
];

const files = [...new Set(edits.map((e) => e.file))];
const texts = new Map(files.map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
let bad = false;
for (const e of edits) {
  const n = texts.get(e.file).split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: the old text occurs ${n} times, not once: ${e.old.slice(0, 70)}\n`); bad = true; }
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once (${edits.length} edits, ${files.length} files)\n`); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).replace(e.old, () => e.new));
for (const f of files) { writeFileSync(resolve(root, f), texts.get(f)); process.stdout.write(`amended ${f}\n`); }
