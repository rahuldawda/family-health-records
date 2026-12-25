// STORY-117 STORY-013 (golden, qa-lead): what the WEB app accepts without a person, over the synthetic digital fixtures (the Android app: apps/mobile/test/STORY-117.auto-accept-app-path.test.ts).
//
// The owner's floor on the app path (OD-040, in place of 120 of 160): web 107 and Android 102 of the 160 expected values, none wrong. The server switch is on (STORY-117), so the
// gate (docs/testing/RELEASE_GATES.md G28) runs every time. Raise TODAY and OWNER_FLOOR only; never lower either.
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

  it(`STORY-117 the count has not fallen below ${TODAY} (guards a fall)`, async () => {
    const m = await measured();
    expect(m.accepted, `${m.accepted} of ${m.expected}`).toBeGreaterThanOrEqual(TODAY);
  }, 120_000);

  // the switch gate (RELEASE_GATES G28)
  it(`STORY-117 AUTO-ACCEPT SWITCH GATE the web app accepts at least ${OWNER_FLOOR.web} of 160 (OD-040)`, async () => {
    const m = await measured();
    expect(m.accepted, `${m.accepted} of ${m.expected}`).toBeGreaterThanOrEqual(OWNER_FLOOR.web);
  }, 120_000);
});
