// STORY-117 STORY-013 (golden, qa-lead): what the WEB app accepts without a person, over the synthetic digital fixtures (the Android app: apps/mobile/test/STORY-117.auto-accept-app-path.test.ts).
//
// THIS TEST ONLY GUARDS AGAINST A FALL. 107 is what the app path accepted on 24 Dec 2026; it is not a floor anyone agreed. The owner's floor of 120 of 160 (OD-027, OD-036) stands,
// is NOT MET on the app path, and BLOCKS switching auto-accept on. A green run here says nothing about that floor. The floor is checked for the switch by the same file run with
// FHR_AUTO_ACCEPT_GATE=1 (docs/testing/RELEASE_GATES.md G28). Raise TODAY when the count rises; never lower it or OWNER_FLOOR.
import { describe, expect, it } from 'vitest';
import { measureAppPath, OWNER_FLOOR } from './app-path.ts';
import { textLayer } from './harness.ts';

const TODAY = 107;
let run: ReturnType<typeof measureAppPath> | null = null;
const measured = () => (run ??= measureAppPath(textLayer));

describe('STORY-117 what the web app accepts without a person', () => {
  it('STORY-117 STORY-013 zero wrong: every value accepted on the app path is right in every field, page and both bounds', async () => {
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
    it(`STORY-117 AUTO-ACCEPT SWITCH GATE the web app accepts at least ${OWNER_FLOOR} of 160 (OD-027, OD-036)`, async () => {
      const m = await measured();
      expect(m.accepted, `${m.accepted} of ${m.expected}`).toBeGreaterThanOrEqual(OWNER_FLOOR);
    }, 120_000);
  }
});
