// STORY-114, STORY-014: a field that opens ready to type asks for the focus itself after it is laid out, exactly once per opening (typed words were lost with `autoFocus`). Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CorrectionAnswer, CorrectionValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const server = vi.hoisted(() => ({ value: null as unknown, answer: null as unknown, sent: [] as unknown[], read: null as null | (() => unknown) }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${Object.values(o).join(' ')}` : k) }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, findNodeHandle: () => null }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/keyboard-safe.tsx', () => ({ KeyboardSafe: 'View' }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: { fontSize: 16, lineHeight: 24 } }), BackButton: 'Pressable', Banner: 'View', Body: 'Text', Button: 'Pressable', RadioRow: 'Pressable', Title: 'Text' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'View' }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'View', StatusChip: 'View' }));
vi.mock('../src/review/parts.tsx', () => ({ CropPicture: 'View', useCrop: () => ({ k: 'loading' }) }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: {} }));
vi.mock('../src/upload/focus.ts', () => ({ focusNode: () => {} }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: {
  read: async () => (server.read ? server.read() : { ok: true, value: server.value }),
  correct: async (_t: string, req: unknown) => { server.sent.push(req); return server.answer; },
} }));

const { ReviewField } = await import('../src/review/fields.tsx');
const { CorrectionSheet } = await import('../src/corrections/CorrectionSheet.tsx');

const stored: CorrectionValue = {
  id: '11111111-1111-4111-8111-111111111111', documentId: 'd-1', profileId: 'p-1', page: 1, bbox: null, rawText: 'LDL 142', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL',
  refText: '< 100', refLow: null, refHigh: 100, flag: 'H', origin: 'ocr', status: 'confirmed', sourceDeleted: false, version: 3, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14',
} as unknown as CorrectionValue;

const calls = { closed: 0, saved: 0, refused: 0 };
const token = async () => 'token';
const sheet = (online = true, corrected = false) => <CorrectionSheet valueId={stored.id} personName="Asha" token={token} online={online} corrected={corrected} onClose={() => { calls.closed++; }} onSaved={() => { calls.saved++; }} onRefused={() => { calls.refused++; }} />;
let tree: (Node | string)[] = [];
const draw = async (online = true) => { tree = await renderSettled(sheet(online)); };
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const press = async (id: string, online = true) => { (el(id).props.onPress as () => void)(); await draw(online); };
const type = async (id: string, x: string) => { (el(id).props.onChangeText as (s: string) => void)(x); await draw(); };
const toWhy = async () => { await press('value-correct'); await type('correct-field', '124'); await press('correct-next'); };

beforeEach(() => { resetRender(); server.value = stored; server.answer = { ok: true, version: 4 } satisfies CorrectionAnswer; server.sent = []; server.read = null; calls.closed = 0; calls.saved = 0; calls.refused = 0; });

/** What the phone does: the field is attached (here: a stand-in that counts), then it is laid out, again and again (it grows, the font or the keyboard changes, the phone is turned). */
function layOut(id: string, times: number, focus: () => void) {
  (el(id).props.ref as { current: unknown }).current = { focus };
  for (let k = 0; k < times; k++) (el(id).props.onLayout as () => void)();
}

describe('STORY-114 the field asks for the focus itself, once per opening', () => {
  it('STORY-114 "Something else": once when it opens, not on a later layout, and once again when it is opened again', async () => {
    const focus = vi.fn();
    await draw();
    await toWhy();
    await press('reason-option-other');
    expect(el('reason-text').props.autoFocus).toBeUndefined();
    expect(focus).not.toHaveBeenCalled(); // not before the field is laid out
    layOut('reason-text', 1, focus);
    expect(focus).toHaveBeenCalledTimes(1);
    await type('reason-text', 'two');
    layOut('reason-text', 2, focus);
    expect(focus).toHaveBeenCalledTimes(1);
    await press('reason-option-read_wrong');
    await press('reason-option-other');
    layOut('reason-text', 2, focus);
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('STORY-014 the value field of "No, change it": once per opening, not on a second layout', async () => {
    const focus = vi.fn();
    const field = () => <ReviewField label="Value" value="1" onChangeText={() => {}} testID="review-change-value" numeric focusOnOpen />;
    tree = await renderSettled(field());
    expect(el('review-change-value').props.autoFocus).toBeUndefined();
    layOut('review-change-value', 2, focus);
    tree = await renderSettled(field());
    layOut('review-change-value', 1, focus);
    expect(focus).toHaveBeenCalledTimes(1);
    resetRender(); // the sheet was closed and opened again
    tree = await renderSettled(field());
    layOut('review-change-value', 1, focus);
    expect(focus).toHaveBeenCalledTimes(2);
  });
  it('STORY-114 a field that was not asked to open the keyboard never takes the focus', async () => {
    const focus = vi.fn();
    tree = await renderSettled(<ReviewField label="Value" value="1" onChangeText={() => {}} testID="correct-field" />);
    layOut('correct-field', 2, focus);
    expect(focus).not.toHaveBeenCalled();
  });
});
