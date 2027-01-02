// STORY-114 AC1 (as changed on 2 January 2027) and STORY-026, Android: on the page of a test every result opens its details, one printed with a sign ("<50") too, and the button to correct it is there and nowhere on the row.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { buildSeries, type ChartRow } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';
import { val } from './helpers/summary-fixtures.ts';

const i18n = createI18n({ locale: 'en-IN' });
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async (load) => ({ ...(await load<typeof import('react-i18next')>()), useTranslation: () => ({ t: i18n.t, i18n: {} }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const plain: Record<string, unknown> = { View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', useWindowDimensions: () => ({ width: 320, height: 640, scale: 1, fontScale: 1 }) };
  return new Proxy(stub, { get: (t, k: string) => plain[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => Object.fromEntries(['Svg', 'Path', 'Circle', 'Rect', 'G', 'Text'].map((n) => [n, n])));
vi.mock('../src/corrections/CorrectionSheet.tsx', () => ({ CorrectionSheet: 'CorrectionSheet' }));
const { TrendScreen } = await import('../src/trends/TrendScreen.tsx');

const LDL = { ref_low: null, ref_high: 100, ref_range_text: '< 100', flag: null };
const ROWS: ChartRow[] = [
  { ...val('LDL_C', '90', '2025-01-10', LDL), id: 'a', profile_id: 'p' },
  { ...val('LDL_C', '0', '2026-01-10', LDL), id: 'b', profile_id: 'p', value_original: '<50', value_normalised: null, unit_normalised: null },
  { ...val('LDL_C', '95', '2026-06-10', LDL), id: 'c', profile_id: 'p' },
];
let tree: (Node | string)[] = [];
const el = (id: string) => byTestId(tree, id);
const nodes = (list: (Node | string)[], f: (n: Node) => boolean): Node[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...nodes(n.children, f)]));
const press = (id: string) => { const p = el(id)!.props; ((p.onPress ?? p.onPressOut) as (e: unknown) => void)({ nativeEvent: {} }); };
const read = async () => ({ ok: true as const, rows: ROWS });
const draw = async (may = true) => {
  const correct = { may, corrected: new Set<string>(), token: async () => 't', personName: 'Asha', onSaved: () => {}, onRefused: () => {} };
  tree = await renderSettled(<TrendScreen plan={{ kind: 'test', code: 'LDL_C' }} series={buildSeries(ROWS)} rows={ROWS} personId="p" read={read as never} person={null} calm={false} online onBack={() => {}} onOpenOwn={() => {}} onSee={() => {}} correct={correct} />);
};
beforeEach(() => { resetRender(); });

describe('STORY-114 AC1 the button to correct a value is in the details', () => {
  it('STORY-114 AC1 no result has it on its row', async () => {
    await draw();
    expect(nodes(tree, (n) => String(n.props.testID ?? '').startsWith('trend-change-'))).toEqual([]);
  });
  it.each([['a', '90 mg/dL', 'In range', '10 Jan 2025'], ['b', '<50 mg/dL', 'In range', '10 Jan 2026']])('STORY-114 AC1 STORY-026 the row of result %s opens its details: value, status, range, date, the way to the report and the button to correct it', async (id, value, status, date) => {
    await draw(); press(`trend-row-${id}`); await draw();
    const sheet = textOf(el('trend-details')!.children);
    for (const words of [value, status, date, 'Report range under 100 mg/dL']) expect(sheet.replace(/\s+/g, ' ')).toContain(words);
    expect(el(`trend-see-${id}`)).not.toBeNull();
    press(`trend-change-${id}`); await draw();
    expect(nodes(tree, (n) => n.type === 'CorrectionSheet').map((n) => n.props.valueId)).toEqual([id]);
  });
  it('STORY-114 AC1 TalkBack hears a sign in words', async () => { await draw(); press('trend-row-b'); await draw(); expect(String(el('trend-detail-value-b')!.props.accessibilityLabel)).toMatch(/^under 50 milligrams/); });
  it('STORY-114 AC1 who may not edit gets the details without the button', async () => {
    await draw(false); press('trend-row-b'); await draw(false); expect(el('trend-details')).not.toBeNull(); expect(el('trend-change-b')).toBeNull();
  });
});
