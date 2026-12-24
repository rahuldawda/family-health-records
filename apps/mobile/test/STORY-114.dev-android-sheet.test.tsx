// STORY-114 (design contract CORRECTIONS.md v1), Android: the sheet "value -> correct -> why" runs core's real store against a fake server. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CorrectionAnswer, CorrectionRead, CorrectionRequest, CorrectionValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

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
vi.mock('../src/review/fields.tsx', () => ({ ChoiceRow: 'View', ErrorLine: 'Text', ReviewField: 'TextInput' }));
vi.mock('../src/review/parts.tsx', () => ({ CropPicture: 'View', useCrop: () => ({ k: 'loading' }) }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: {} }));
vi.mock('../src/upload/focus.ts', () => ({ focusNode: () => {} }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: {
  read: async () => (server.read ? server.read() : { ok: true, value: server.value }),
  correct: async (_t: string, req: unknown) => { server.sent.push(req); return server.answer; },
} }));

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
const has = (id: string) => byTestId(tree, id) !== null;
const press = async (id: string, online = true) => { (el(id).props.onPress as () => void)(); await draw(online); };
const type = async (id: string, x: string) => { (el(id).props.onChangeText as (s: string) => void)(x); await draw(); };
const systemBack = async () => { const find = (l: (Node | string)[]): Node | null => { for (const n of l) { if (typeof n === 'string') continue; if (n.type === 'Modal') return n; const f = find(n.children); if (f) return f; } return null; }; (find(tree)!.props.onRequestClose as () => void)(); await draw(); };
const toWhy = async () => { await press('value-correct'); await type('correct-field', '124'); await press('correct-next'); };

beforeEach(() => { resetRender(); server.value = stored; server.answer = { ok: true, version: 4 } satisfies CorrectionAnswer; server.sent = []; server.read = null; calls.closed = 0; calls.saved = 0; calls.refused = 0; });

describe('STORY-114 the sheet of a correction on Android', () => {
  it('STORY-114 AC2 shows the value, the report and the person, then the two fields with what is stored', async () => {
    await draw();
    expect(textOf(el('value-report').children)).toContain('Asha');
    expect(has('value-correct')).toBe(true);
    expect(has('value-remove-ask')).toBe(true);
    await press('value-correct');
    expect(el('correct-field').props.value).toBe('142');
    expect(el('correct-field').props.autoFocus).toBeUndefined();
    expect(has('correct-range-note')).toBe(true);
  });
  it('STORY-114 a test name the phone cut inside a word is drawn again smaller (design, section 152)', async () => {
    await draw();
    expect(el('value-title').props.tight).toBe(false);
    (el('value-title').props.onTextLayout as (e: unknown) => void)({ nativeEvent: { lines: [{ text: 'Triglycerid' }, { text: 'es' }] } });
    await draw();
    expect(el('value-title').props.tight).toBe(true);
  });
  it('STORY-114 AC6 nothing changed, or no reason, stops before anything is sent', async () => {
    await draw(); await press('value-correct'); await press('correct-next');
    expect(has('correct-field-error')).toBe(true);
    await type('correct-field', '124'); await press('correct-next'); await press('reason-save');
    expect(has('reason-error')).toBe(true);
    expect(server.sent).toHaveLength(0);
  });
  it('STORY-114 AC6 AC8 "Something else" opens a field of its own, with the privacy note; the save carries the words and the version read', async () => {
    await draw(); await toWhy();
    expect(has('reason-text')).toBe(false);
    await press('reason-option-other');
    expect(el('reason-text').props.autoComplete).toBe('off');
    expect(has('reason-text-note')).toBe(true);
    await type('reason-text', 'typo in the report');
    server.read = () => ({ ok: true, value: { ...stored, valueOriginal: '124', version: 4 } }) satisfies CorrectionRead;
    await press('reason-save');
    expect(server.sent as CorrectionRequest[]).toEqual([expect.objectContaining({ p_value_id: stored.id, p_expected_version: 3, p_value_original: '124', p_reason_code: 'other', p_reason: 'typo in the report' })]);
    expect(has('changes-done')).toBe(true);
    expect(calls.saved).toBe(1);
  });
  it('STORY-114 Back goes one step back inside the sheet and keeps what was typed, then closes it', async () => {
    await draw(); await toWhy();
    await systemBack();
    expect(el('correct-field').props.value).toBe('124');
    await systemBack();
    expect(has('value-correct')).toBe(true);
    expect(calls.closed).toBe(0);
    await systemBack();
    expect(calls.closed).toBe(1);
  });
  it('STORY-114 a lost answer with no read-back claims nothing and keeps the form', async () => {
    await draw(); await toWhy(); await press('reason-option-read_wrong');
    server.answer = { ok: false, kind: 'no_answer' };
    server.read = () => ({ ok: false, code: 'offline' });
    await press('reason-save');
    expect(has('reason-unsure')).toBe(true);
    expect(has('reason-save')).toBe(true);
    expect(calls.saved).toBe(0);
  });
  it('STORY-114 a value changed by someone else: the fields step says what it is now', async () => {
    await draw(); await toWhy(); await press('reason-option-read_wrong');
    server.answer = { ok: false, kind: 'changed_meanwhile' };
    server.read = () => ({ ok: true, value: { ...stored, valueOriginal: '130', version: 4 } });
    await press('reason-save');
    expect(has('reason-conflict')).toBe(true);
    expect(has('correct-field')).toBe(true);
  });
  it('STORY-114 AC1 a role that changed: said once, the screens behind are told, and "Correct this value" is gone', async () => {
    await draw(); await toWhy(); await press('reason-option-read_wrong');
    server.answer = { ok: false, kind: 'not_allowed' };
    await press('reason-save');
    expect(calls.refused).toBe(1);
    await systemBack(); await systemBack();
    expect(has('value-correct')).toBe(false);
    expect(has('reason-refused')).toBe(true);
  });
  it('STORY-114 without a connection the button is off and says why', async () => {
    await draw(false);
    expect(el('value-correct').props.disabled).toBe(true);
    expect(has('value-correct-offline')).toBe(true);
  });
  it('STORY-114 AC11 a deleted report: no picture to compare, and the value can still be corrected', async () => {
    server.value = { ...stored, noReport: true };
    await draw();
    expect(has('value-no-picture')).toBe(true);
    expect(has('value-correct')).toBe(true);
  });
});
