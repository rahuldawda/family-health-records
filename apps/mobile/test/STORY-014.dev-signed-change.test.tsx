// STORY-014 with OD-037 (design-manager section 115), Android: "Change this value" and the unreadable row have the sign control, and what is saved keeps the sign. Made-up values.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const Field = 'TextInput' as unknown as (p: object) => null;
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', Modal: 'Modal', ScrollView: 'ScrollView', Pressable: 'Pressable', useWindowDimensions: () => ({ width: 360, height: 640, fontScale: 1 }) }));
vi.mock('../src/keyboard-safe.tsx', () => ({ KeyboardSafe: 'View' }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: {} }), Body: 'Text', Button: 'Pressable', Heading: 'Text', Screen: 'View', Title: 'Text', BackButton: 'Pressable', Banner: 'View', RadioRow: 'Pressable' }));
vi.mock('../src/review/fields.tsx', () => ({ ChoiceRow: 'Pressable', ErrorLine: 'Text', ReviewField: ({ error, ...p }: { error?: unknown }) => [<Field key="f" {...p} />, error] }));
vi.mock('../src/review/Notices.tsx', () => ({ SaveNotices: 'View' }));
vi.mock('../src/review/Frame.tsx', () => ({ ValueFrame: ({ children, bar }: { children: unknown; bar: unknown }) => [children, bar] }));
vi.mock('../src/review/parts.tsx', () => ({ MoreMenu: 'View' }));
const { ChangeValue } = await import('../src/review/ChangeValue.tsx');
const { UnreadableRow } = await import('../src/review/UnreadableRow.tsx');

const value: ReviewValue = { id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'LDL <50', markerCode: 'LDL_C', valueOriginal: '<50', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending' };
const sent: unknown[] = [];
const state = { saving: false, problem: null } as unknown as ReviewState;
const store = { change: async (f: unknown) => { sent.push(f); return true; }, saveForm: async (f: unknown) => { sent.push(f); return true; } } as unknown as ReviewStore;
const change = () => <ChangeValue state={state} store={store} value={value} online onClose={() => {}} />;
const unreadable = () => <UnreadableRow {...({ state, store, pictures: {}, value, docDate: null, personName: 'Asha', forName: 'Asha', canAnswer: true, online: true, footer: null, onBack: () => {} } as unknown as Parameters<typeof UnreadableRow>[0])} />;

let tree: (Node | string)[] = [];
let screen = change;
const draw = async () => { tree = await renderSettled(screen()); };
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const press = async (id: string) => { (el(id).props.onPress as () => void)(); await draw(); };
const type = async (id: string, x: string) => { (el(id).props.onChangeText as (s: string) => void)(x); await draw(); };
beforeEach(() => { resetRender(); sent.length = 0; });

describe('STORY-014 the sign of a changed result (Android)', () => {
  it('STORY-014 "Change this value": "<50" starts as 50 and "Less than"; 60 is saved with the sign', async () => {
    screen = change; await draw();
    expect(el('review-change-value').props.value).toBe('50');
    expect(el('review-change-sign-lt').props.selected).toBe(true);
    expect(el('review-change-sign-lt').props.spoken).toBe('changes.sign.ltSpoken');
    await type('review-change-value', '60'); await press('review-change-save');
    expect(sent).toEqual([expect.objectContaining({ value: '60', sign: '<' })]);
  });
  it('STORY-014 a number with commas is saved as typed, on both forms', async () => {
    screen = change; await draw(); await type('review-change-value', '1,60,000'); await press('review-change-save');
    screen = unreadable; resetRender(); await draw(); await type('unreadable-value', '<1,60,000'); await press('unreadable-save');
    expect(sent).toEqual([expect.objectContaining({ value: '1,60,000', sign: '<' }), expect.objectContaining({ kind: 'listed', fields: expect.objectContaining({ value: '1,60,000', sign: '<' }) })]);
  });
  it('STORY-014 a sign typed in the field is named, and nothing is saved', async () => {
    screen = change; await draw();
    await type('review-change-value', '<60'); await press('review-change-save');
    expect(textOf(el('review-change-value-error').children)).toBe('changes.numberOnly');
    expect(sent).toEqual([]);
  });
  it('STORY-134 (STORY-127) the row that needs something has one field for the result, sign and number together as the paper prints them', async () => {
    screen = unreadable; await draw();
    expect(el('unreadable-value').props.value).toBe('<50');
    await type('unreadable-value', '< abc'); await press('unreadable-save');
    expect(textOf(el('unreadable-value-error').children)).toBe('checkAll.form.valueMissing');
    expect(sent).toEqual([]);
    await type('unreadable-value', '<60'); await press('unreadable-save');
    expect(sent).toEqual([expect.objectContaining({ kind: 'listed', fields: { markerCode: 'LDL_C', value: '60', unit: 'mg/dL', sign: '<' } })]);
  });
});
