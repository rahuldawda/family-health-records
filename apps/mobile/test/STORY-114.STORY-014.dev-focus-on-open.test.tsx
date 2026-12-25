// STORY-114, STORY-014: a field that opens ready to type stands in the native box that opens its keyboard, one box per opening; JavaScript never focuses it (typed words were lost with `autoFocus`). Made-up values only.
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
const { attachFocusOnOpen } = await import('../src/focus-on-open.ts');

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

/** The native box, as a stand-in. */
const boxes = (nodes: (Node | string)[]): Node[] => nodes.flatMap((n) => (typeof n === 'string' ? [] : [...(n.type === 'focus-on-open' ? [n] : []), ...boxes(n.children)]));
/** what the one box holds */
const held = (): string[] => boxes(tree).map((b) => { expect(b.props.open).toBe(true); return String((b.children[0] as Node).props.testID); });
const field = () => <ReviewField label="Value" value="1" onChangeText={() => {}} testID="review-change-value" numeric focusOnOpen />;
const plain = (id: string) => { for (const prop of ['autoFocus', 'onLayout']) expect(el(id).props[prop], prop).toBeUndefined(); };

beforeEach(() => { attachFocusOnOpen('focus-on-open' as never); });

describe('STORY-114 the field that opens ready to type', () => {
  it('STORY-114 "Something else": the reason field is in the box only while it is shown, so each opening has its own', async () => {
    await draw();
    await toWhy();
    expect(held()).toEqual([]);
    await press('reason-option-other');
    plain('reason-text');
    expect(held()).toEqual(['reason-text']);
    await type('reason-text', 'two');
    expect(held()).toEqual(['reason-text']);
    await press('reason-option-read_wrong');
    expect(held()).toEqual([]);
  });
  it('STORY-014 the value field of "No, change it" is in the box', async () => {
    tree = await renderSettled(field());
    plain('review-change-value');
    expect(held()).toEqual(['review-change-value']);
  });
  it('STORY-114 a field that was not asked to open the keyboard has no box', async () => {
    tree = await renderSettled(<ReviewField label="Value" value="1" onChangeText={() => {}} testID="correct-field" />);
    expect(held()).toEqual([]);
  });
  it('STORY-014 without the native box the field is drawn as it is', async () => {
    attachFocusOnOpen(null);
    tree = await renderSettled(field());
    expect(el('review-change-value')).toBeDefined();
    expect(held()).toEqual([]);
  });
});
