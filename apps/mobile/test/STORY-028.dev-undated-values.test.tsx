// STORY-028: Home with checked values it cannot draw (a report saved without a date): a true sentence, the High and Low ones counted, and one panel with one "Check them" in every mix.
// The real summary provider, summary slot and Values to check slot together. Synthetic values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartRow } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byTestId, renderSettled, resetRender, textOf } from './helpers/mini-render.ts';
import { high, val } from './helpers/summary-fixtures.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks, useLayoutEffect: () => {} }));
const i18n = createI18n({ locale: 'en-IN' }).instance;
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: i18n.t.bind(i18n) }) }));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', AccessibilityInfo: { setAccessibilityFocus: () => {} }, findNodeHandle: () => null,
  useWindowDimensions: () => ({ width: 360, height: 640, scale: 2, fontScale: 1 }), StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 }, Platform: { OS: 'android' },
}));
vi.mock('../src/kit.tsx', () => ({ Heading: 'Text', Sheet: 'View', useColors: () => ({}), useScale: () => ({ heading: {}, body: {}, small: {}, label: {}, regular: { value: {} } }), Banner: 'View', Button: (p: { label: string; testID?: string }) => <button data-testid={p.testID}>{p.label}</button> }));
vi.mock('../src/home/home-scroll.ts', () => ({ scrollHomeTo: () => {} }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ useOptionalPersonChoice: () => ({ status: 'ready', people: [] }) }));
const world = vi.hoisted(() => ({ waiting: 0, checked: 0 }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { counts: async () => ({ ok: true, waiting: world.waiting, checked: world.checked }) } }));
vi.mock('../src/review/access.ts', () => ({ setReviewAccess: () => {}, useReviewAccess: () => 'owner', mayAnswer: () => true, openValuesToCheck: () => {}, cachedCounts: () => undefined, cacheCounts: () => {} }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', waitingActors: () => ({ by: null, canConfirm: true }), log: () => {} }));

const { SummaryProvider } = await import('../src/summary/SummaryProvider.tsx');
const { SummarySlot } = await import('../src/home/SummarySlot.tsx');
const { ValuesToCheckSlot } = await import('../src/home/ValuesToCheckSlot.tsx');

const undatedHigh = () => ({ ...high('LDL_C', '190', '2026-01-01'), taken_on: null });
const undatedFine = () => ({ ...val('LDL_C', '90', '2026-01-01', { flag: null, ref_high: 100 }), taken_on: null });
const choice = { resolve: () => ({ personId: 'p-1' }) } as never;
const family = { loadFamilyRows: async () => ({ ok: true }) } as never;
const token = async () => 'token';

async function home(rows: ChartRow[], waiting = 0, look: 'standard' | 'calm' = 'standard') {
  world.waiting = waiting; world.checked = rows.length;
  const read = async () => ({ ok: true as const, rows, pending: waiting, reports: 1 });
  return renderSettled(
      <SummaryProvider choice={choice} read={read} family={family} getToken={token} online onOpenReports={() => {}}>
        <SummarySlot look={look} />
        <ValuesToCheckSlot look={look} choice={choice} token={token} online family={family} />
      </SummaryProvider>,
  );
}
const FLAGGED_1 = '1 High or Low value is not shown here. Open Reports to see it.';
const NOT_SHOWN = 'These values can\'t be shown here.';
beforeEach(() => resetRender());

describe('STORY-028 Home and checked values it cannot draw (Android)', () => {
  for (const look of ['standard', 'calm'] as const) {
    it(`STORY-028 ${look}: an undated High, all checked: the count of High or Low values alone, never "No results to show"`, async () => {
      const t = await home([undatedHigh()], 0, look);
      expect(textOf([byTestId(t, 'summary-not-shown-flagged')!]).trim()).toBe(FLAGGED_1);
      expect(textOf(t)).not.toContain('No results to show');
      expect(byTestId(t, 'summary-not-shown')).toBeNull();
    });
    it(`STORY-028 ${look}: an undated value in range, all checked: the sentence that the values cannot be shown here`, async () => {
      const t = await home([undatedFine()], 0, look);
      expect(textOf([byTestId(t, 'summary-not-shown')!]).trim()).toContain(NOT_SHOWN);
      expect(textOf([byTestId(t, 'summary-open-reports')!]).trim(), 'the way to them is a button').toBe('Open Reports');
      expect(textOf(t)).not.toContain('No results to show');
    });
    it(`STORY-028 ${look}: an undated High with others waiting: one way to check them, and the High or Low line above it`, async () => {
      const t = await home([undatedHigh()], 3, look);
      expect(byTestId(t, 'review-card')).toBeNull();
      // Standard: the count is itself the button (STORY-132); Calm has its panel with "Check them"
      expect(textOf([byTestId(t, 'summary-waiting-check')!]).trim()).toBe(look === 'calm' ? 'Check them' : '3 values to check');
      expect(textOf(t).match(/Check them/g) ?? []).toHaveLength(look === 'calm' ? 1 : 0);
      expect(textOf(t).match(/3 values/g)).toHaveLength(1);
      expect(textOf(t).indexOf(FLAGGED_1)).toBeGreaterThan(-1);
      expect(textOf(t).indexOf(FLAGGED_1)).toBeLessThan(textOf(t).indexOf('3 values to check'));
    });
  }
  it('STORY-028 an undated High beside a drawn value in range: the line is first, and "No High or Low in the latest results." is not said', async () => {
    const t = await home([undatedHigh(), val('HDL_C', '50', '2026-01-01', { flag: null, ref_low: 40, ref_high: null })]);
    expect(textOf(t).indexOf(FLAGGED_1)).toBeLessThan(textOf(t).indexOf('In range'));
    expect(textOf(t)).not.toContain('No High or Low in the latest results.');
  });
  it('STORY-028 drawn values and others waiting: the Values to check card as before', async () => {
    const t = await home([val('HDL_C', '50', '2026-01-01', { flag: null, ref_low: 40, ref_high: null })], 3);
    expect(byTestId(t, 'review-card')).not.toBeNull();
    expect(byTestId(t, 'summary-waiting')).toBeNull();
  });
  it('STORY-028 old High or Low values of a test whose newest value is normal are not announced', async () => {
    const outside = (text: string, date: string, flag: string | null) => val('GLOBULIN', text, date, { unit: 'g/dL', flag, ref_low: 32, ref_high: 36 });
    const t = await home([outside('30', '2019-01-01', 'L'), outside('34', '2026-01-01', null)]);
    expect(byTestId(t, 'summary-not-shown-flagged')).toBeNull();
    expect(byTestId(t, 'summary-not-shown')).not.toBeNull();
  });
  it('STORY-028 an undated value of a deleted report: no sentence that points at Reports for it', async () => {
    const t = await home([{ ...undatedHigh(), source_deleted: true }]);
    expect(byTestId(t, 'summary-not-shown-flagged')).toBeNull();
    expect(byTestId(t, 'summary-not-shown')).toBeNull();
    expect(byTestId(t, 'summary-empty-read')).not.toBeNull();
  });
});
