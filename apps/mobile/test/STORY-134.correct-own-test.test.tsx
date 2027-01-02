// STORY-134 (STORY-125, STORY-127), Android: a test that is not in the list can be corrected under its own name, moved to a test of the list, and back. The sheet runs core's real store against a fake server. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CorrectionAnswer, CorrectionValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const server = vi.hoisted(() => ({ value: null as unknown, answer: null as unknown, sent: [] as unknown[], read: null as null | (() => unknown) }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${Object.values(o).join(' ')}` : k) }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', useWindowDimensions: () => ({ width: 360, height: 640, fontScale: 1 }), AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, findNodeHandle: () => null }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/keyboard-safe.tsx', () => ({ KeyboardSafe: 'View' }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: { fontSize: 16, lineHeight: 24 } }), BackButton: 'Pressable', Banner: 'View', Body: 'Text', Button: 'Pressable', RadioRow: 'Pressable', Title: 'Text' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'View' }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'View', StatusChip: 'View' }));
vi.mock('../src/review/fields.tsx', () => ({ ChoiceRow: 'View', ErrorLine: 'Text', ReviewField: 'TextInput' }));
vi.mock('../src/review/parts.tsx', () => ({ CropPicture: 'View', useCrop: () => ({ k: 'loading' }) }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: {} }));
vi.mock('../src/upload/focus.ts', () => ({ focusNode: () => {} }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: {
  read: async () => (server.read ? server.read() : { ok: true, value: server.value }),
  saveOwnTest: async (_t: string, req: unknown) => { server.sent.push(req); return server.answer; },
  correct: async (_t: string, req: unknown) => { server.sent.push(req); return server.answer; },
} }));

const { CorrectionSheet } = await import('../src/corrections/CorrectionSheet.tsx');

const stored: CorrectionValue = {
  id: '11111111-1111-4111-8111-111111111111', documentId: 'd-1', profileId: 'p-1', page: 1, bbox: null, rawText: 'EXAMPLE PROTEIN 2.1 mg/dL', markerCode: null, ownTestName: 'Example protein', printedName: 'EXAMPLE PROTEIN', printedSample: 'blood', valueOriginal: '2.1', unitOriginal: 'mg/dL', valueNormalised: 2.1, unitNormalised: 'mg/dL',
  refRangeText: '1.6 - 2.6', refLow: 1.6, refHigh: 2.6, flag: null, origin: 'ocr', status: 'confirmed', sourceDeleted: false, version: 3, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14',
} as unknown as CorrectionValue;

const calls = { closed: 0, saved: 0, refused: 0 };
const token = async () => 'token';
const sheet = (online = true, corrected = false) => <CorrectionSheet valueId={stored.id} personName="Asha" token={token} online={online} corrected={corrected} onClose={() => { calls.closed++; }} onSaved={() => { calls.saved++; }} onRefused={() => { calls.refused++; }} />;
let tree: (Node | string)[] = [];
const draw = async (online = true) => { tree = await renderSettled(sheet(online)); };
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const has = (id: string) => byTestId(tree, id) !== null;
const press = async (id: string, online = true) => { (el(id).props.onPress as () => void)(); await draw(online); };
const type = async (id: string, x: string) => { (el(id).props.onChangeText as (s: string) => void)(x); await draw(); };

beforeEach(() => { resetRender(); server.value = stored; server.answer = { ok: true, version: 4 } satisfies CorrectionAnswer; server.sent = []; server.read = null; calls.closed = 0; calls.saved = 0; calls.refused = 0; });


describe('STORY-134 correcting a test that is not in the list', () => {
  it('STORY-134 name, value, unit and range start as printed; what was changed is said before "Save" and sent under its own name', async () => {
    await draw(); await press('value-correct');
    expect(['name', 'value', 'unit', 'range'].map((f) => el(`correct-own-${f}`).props.value)).toEqual(['Example protein', '2.1', 'mg/dL', '1.6 - 2.6']);
    await type('correct-own-value', '2.3'); await type('correct-own-name', 'Example protein A'); await press('correct-next');
    expect(textOf(el('reason-effect').children)).toContain('changes.fromTo 2.1 mg/dL 2.3 mg/dL'); expect(textOf(el('reason-effect').children)).toContain('changes.fromToTest Example protein Example protein A');
    await press('reason-option-read_wrong'); await press('reason-save');
    expect(server.sent).toEqual([expect.objectContaining({ p_own_test_name: 'Example protein A', p_value_original: '2.3', p_unit_original: 'mg/dL', p_ref_range_text: '1.6 - 2.6' })]); expect(calls.saved).toBe(1);
  });
  it('STORY-134 nothing changed, and a field that is wrong: said at the fields, and nothing is sent', async () => {
    await draw(); await press('value-correct'); await press('correct-next');
    expect(has('correct-own-nothing')).toBe(true);
    await type('correct-own-value', ''); await press('correct-next');
    expect(el('correct-own-value').props.invalid).toBe(true); expect(has('correct-own-nothing')).toBe(false); expect(has('reason-title')).toBe(false); expect(server.sent).toEqual([]);
  });
  it('STORY-134 a test of the list can be chosen, and the name on the paper kept after all', async () => {
    await draw(); await press('value-correct'); await press('correct-test'); await type('correct-test-search', 'hemoglobin'); await press('correct-test-option-HGB');
    expect(has('correct-own-name')).toBe(false); expect(el('correct-field').props.value).toBe('2.1');
    await press('correct-test'); await press('correct-test-keep');
    expect(el('correct-own-name').props.value).toBe('Example protein');
  });
});
