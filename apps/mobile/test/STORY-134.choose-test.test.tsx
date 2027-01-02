// STORY-134, Android: the host of the page that checks a report and "Add a missing value", with their state. The real core store and forms run against a fake server; React's hooks are those of helpers/mini-render.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NewReading, ReviewValue, RowAnswer } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const h = vi.hoisted(() => ({ values: [] as unknown[], reads: 0, sent: [] as unknown[][], added: [] as { at: { valueId: string }; reading: unknown }[], answers: [] as unknown[], addAnswers: [] as unknown[], may: true, mayChange: true, trash: null as null | number, online: true, logs: [] as unknown[], ids: 0, fontScale: 1 }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks, memo: (c: unknown) => c }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o && 'count' in o ? `${k} ${String(o.count)}` : k) }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', Modal: 'Modal', ScrollView: 'ScrollView', Pressable: 'Pressable', Image: 'Image', AccessibilityInfo: { setAccessibilityFocus: () => {} }, findNodeHandle: () => null, useWindowDimensions: () => ({ width: 360, height: 640, fontScale: h.fontScale }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/text.tsx', () => ({ Text: 'Text', TextInput: 'TextInput' }));
vi.mock('../src/look.ts', () => ({ useSide: () => 16, useStacked: () => false }));
vi.mock('../src/kit.tsx', () => {
  const Box = (p: { children?: unknown; header?: unknown; footer?: unknown }) => [p.header, p.children, p.footer];
  return { useColors: () => ({}), useScale: () => ({ calm: false, body: {}, small: {}, label: {}, gap: { section: 32 }, buttonMin: 48, regular: { value: { size: 24, lineHeight: 30 } } }), Body: 'Text', Banner: 'Text', Title: 'Text', Heading: 'Text', Button: 'Pressable', BackButton: 'Pressable', RadioRow: 'Pressable', ChoiceMark: 'View', Screen: Box, Sheet: Box };
});
vi.mock('../src/FullScreen.tsx', () => ({ FullScreen: (p: { children: unknown }) => p.children }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: () => null }));
vi.mock('../src/reports/SeeOnReport.tsx', () => ({ SeeOnReport: 'SeeOnReport' }));
vi.mock('../src/review/check/PagePicture.tsx', () => ({ PagePicture: 'PagePicture' }));
vi.mock('../src/review/check/StripPicture.tsx', () => ({ StripPicture: 'StripPicture' }));
vi.mock('../src/review/check/useStrips.ts', () => ({ useStrips: (_p: unknown, _d: unknown, rows: { id: string }[]) => ({ strips: new Map(rows.map((r) => [r.id, {}])), retry: () => {} }) }));
vi.mock('../src/review/fields.tsx', () => ({ ChoiceRow: 'Pressable', ErrorLine: 'Text', ReviewField: 'ReviewField' }));
vi.mock('../src/new-id.ts', () => ({ newId: () => `new-${++h.ids}` }));
vi.mock('../src/trends/chart-api.ts', () => ({ chartApi: { chartValues: async () => ({ ok: true, rows: [] }) } }));
vi.mock('../src/reports/hooks.ts', async () => {
  const view = () => ({ report: { id: 'd1', profileId: 'p1', unknownVersion: false }, trashDays: h.trash, mayChange: h.mayChange });
  const ctl = { subscribe: () => () => {}, state: () => STATE, load: async () => {} };
  const STATE = { status: 'ready', get view() { return VIEW; } }; const VIEW = view();
  return { useReportScreen: () => ctl };
});
vi.mock('../src/review/access.ts', () => ({ mayAnswer: () => h.may, useReviewAccess: () => 'owner', countAnswered: () => {} }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: {
  ofReport: async () => { h.reads++; return { ok: true, values: h.values }; },
  answerMany: async (_t: string, _d: string, a: RowAnswer[]) => { h.sent.push(a); return (h.answers.shift() as unknown[]) ?? a.map((x) => ({ id: x.id, ok: true })); },
  addReading: async (_t: string, at: { valueId: string }, reading: NewReading) => { h.added.push({ at, reading }); return h.addAnswers.shift() ?? { ok: true }; },
} }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), log: (...a: unknown[]) => { h.logs.push(a); }, reportScreenData: () => ({ documentDate: '2026-12-12', personName: 'Asha', pages: 2 }) }));

const { CheckHost } = await import('../src/review/check/CheckHost.tsx');
const { dropHeld } = await import('../src/review/check/held.ts');

const val = (n: number, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: `v${n}`, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, n / 20, 0.8, n / 20 + 0.02], rawText: 'HAEMOGLOBIN 13.8 g/dL 13 - 17', markerCode: 'HGB', printedName: 'HAEMOGLOBIN', printedHeading: null, printedSample: 'blood', waitReason: 'not_digital', version: 1, digital: true,
  valueOriginal: '13.8', unitOriginal: 'g/dL', valueNormalised: 13.8, unitNormalised: 'g/dL', refRangeText: '13 - 17', refLow: 13, refHigh: 17, flag: null, origin: 'parser', status: 'pending', ...o,
} as ReviewValue);
const pictures = {} as never; const token = async () => 'tok'; const family = {} as never;
const back = { current: null as (() => boolean) | null };
const closed = vi.fn(); const oneByOne = vi.fn(); const openReport = vi.fn();
let tree: (Node | string)[] = [];
let screen: () => React.ReactElement;
const host = () => <CheckHost documentId="d1" pictures={pictures} token={token} online={h.online} family={family} footer={null} onClose={closed} onOneByOne={oneByOne} onReport={openReport} backRef={back} />;
const draw = async () => { tree = await renderSettled(screen()); };
const has = (id: string) => byTestId(tree, id) !== null;
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const press = async (id: string) => { const p = el(id).props; if (!p.disabled) { const on = (p.onPress ?? p.onPressOut) as (e?: unknown) => void; on({ nativeEvent: {} }); } await draw(); };
const type = async (id: string, x: string) => { (el(id).props.onChangeText as (s: string) => void)(x); await draw(); };
const all = (nodes: (Node | string)[], f: (n: Node) => boolean): Node[] => nodes.flatMap((n) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...all(n.children, f)]));
};
beforeEach(async () => {
  dropHeld(); resetRender(); vi.clearAllMocks();
  Object.assign(h, { values: [1, 2, 3, 4, 5].map((n) => val(n)), reads: 0, sent: [], added: [], answers: [], addAnswers: [], may: true, mayChange: true, online: true, logs: [], ids: 0, fontScale: 1 });
  screen = host;
});

describe('STORY-134 (STORY-127 AC6, STORY-014 AC-8) "Choose a test from the list" in the form of a row', () => {
  it('STORY-134 STORY-014 AC-8 no unit to choose before a test is chosen; then its units, and the number, the unit and the range of the paper are kept; "Done" gives the row that test, and nothing is sent', async () => {
    h.values = [val(1, { markerCode: null, printedName: 'EXAMPLE PROTEIN', rawText: 'EXAMPLE PROTEIN 13.8 g/dL 13 - 17' })];
    await draw(); await press('check-fix-v1');
    const units = () => all(tree, (n) => String(n.props.testID ?? '').startsWith('row-form-unit-')).map((n) => [n.props.testID, n.props.selected]);
    expect(el('row-form-keep').props.checked).toBe(true); expect(units()).toEqual([]);
    await press('row-form-choose');
    expect(has('row-form-name')).toBe(false); expect(has('row-form-unit')).toBe(true); expect(units()).toEqual([]);
    await type('row-form-test', 'hemoglobin'); expect(units()).toEqual([]);
    await press('row-form-test-option-HGB');
    expect(units()).toContainEqual(['row-form-unit-g/dL', true]);
    expect(['value', 'range'].map((f) => el(`row-form-${f}`).props.value)).toEqual(['13.8', '13 - 17']);
    await press('row-form-done');
    expect(textOf(el('check-name-v1').children)).toBe('Hemoglobin'); expect(textOf(el('check-value-v1').children).replace(/\s+/g, ' ')).toBe('13.8 g/dL');
    expect(el('check-tick-v1').props.accessibilityState).toMatchObject({ checked: true }); expect(h.sent).toEqual([]);
  });
  it('STORY-134 STORY-014 AC-8 a unit the test does not take stays in the choice as printed, and "Done" asks for another', async () => {
    h.values = [val(1, { markerCode: null, printedName: 'EXAMPLE PROTEIN', unitOriginal: 'mmol/L', rawText: 'EXAMPLE PROTEIN 13.8 mmol/L 13 - 17' })];
    await draw(); await press('check-fix-v1'); await press('row-form-choose'); await type('row-form-test', 'hemoglobin'); await press('row-form-test-option-HGB');
    expect(el('row-form-unit-mmol/L').props.selected).toBe(true);
    await press('row-form-done'); expect(has('row-form-unit-error')).toBe(true); expect(h.sent).toEqual([]);
    await press('row-form-unit-g/dL'); await press('row-form-done');
    expect(textOf(el('check-value-v1').children).replace(/\s+/g, ' ')).toBe('13.8 g/dL');
  });
});
