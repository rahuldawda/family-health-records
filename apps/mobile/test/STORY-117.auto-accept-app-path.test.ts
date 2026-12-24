// STORY-117 STORY-013 (golden, qa-lead): what the ANDROID app accepts without a person: PDFium's characters of the synthetic digital fixtures (the dumps in data/, as the other Android
// parity tests read them) through groupPdfiumChars, then the same readLayouts as the web (packages/core/test/golden/app-path.ts).
//
// THIS TEST ONLY GUARDS AGAINST A FALL. 102 is what the app path accepted on 24 Dec 2026; it is not a floor anyone agreed. The owner's floor of 120 of 160 (OD-027, OD-036) stands,
// is NOT MET on the app path, and BLOCKS switching auto-accept on. A green run here says nothing about that floor. The floor is checked for the switch by the same file run with
// FHR_AUTO_ACCEPT_GATE=1 (docs/testing/RELEASE_GATES.md G28). Raise TODAY when the count rises; never lower it or OWNER_FLOOR.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { measureAppPath, OWNER_FLOOR } from '../../../packages/core/test/golden/app-path.ts';
import { digitalFixtures } from '../../../packages/core/test/golden/harness.ts';
import { groupPdfiumChars } from '../modules/fhr-pdf/index.ts';

type Dump = Record<string, { page: number; width: number; height: number; chars: [string, number, number, number, number][] }[]>;
const readDump = (name: string) => JSON.parse(gunzipSync(readFileSync(join(import.meta.dirname, 'data', name))).toString('utf8')) as Dump;
const dump: Dump = { ...readDump('pdfium-chars-reports.json.gz'), ...readDump('pdfium-chars-fx37-fx38.json.gz') };

const TODAY = 102;
let run: ReturnType<typeof measureAppPath> | null = null;
const measured = () => (run ??= measureAppPath(async (fx) => dump[fx.id]!.map((p) => {
  const height = Math.round(p.height);
  return { page: p.page, width: Math.round(p.width), height, images: [], items: groupPdfiumChars(p.chars.map(([c, left, right, bottom, top]) => ({ c, left, right, bottom, top })), height) };
})));

describe('STORY-117 what the Android app accepts without a person', () => {
  it('STORY-117 STORY-013 zero wrong: every value accepted on the app path is right in every field, page and both bounds', async () => {
    expect(digitalFixtures().filter((f) => dump[f.id] === undefined).map((f) => f.id), 'every digital fixture has its characters').toEqual([]);
    const m = await measured();
    expect(m.wrong).toEqual([]);
    expect([m.fixtures >= 33, m.expected >= 160]).toEqual([true, true]);
  }, 120_000);

  it(`STORY-117 the count has not fallen below ${TODAY} (guards a fall only: the owner's ${OWNER_FLOOR} of 160 is not met and blocks the switch)`, async () => {
    const m = await measured();
    expect(m.accepted, `${m.accepted} of ${m.expected}`).toBeGreaterThanOrEqual(TODAY);
  }, 120_000);

  // the switch gate (RELEASE_GATES G28): registered only when asked for, so a pull request is neither red nor shows a skipped test
  if (process.env.FHR_AUTO_ACCEPT_GATE === '1') {
    it(`STORY-117 AUTO-ACCEPT SWITCH GATE the Android app accepts at least ${OWNER_FLOOR} of 160 (OD-027, OD-036)`, async () => {
      const m = await measured();
      expect(m.accepted, `${m.accepted} of ${m.expected}`).toBeGreaterThanOrEqual(OWNER_FLOOR);
    }, 120_000);
  }
});
