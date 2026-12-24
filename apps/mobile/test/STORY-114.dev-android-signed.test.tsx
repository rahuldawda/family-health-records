// STORY-114 (OD-037; design-manager, 23 Dec 2026), Android: a result with a sign can be corrected. The sheet runs core's real store against a fake server. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CorrectionAnswer, CorrectionRequest, CorrectionValue } from '@fhr/core';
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

beforeEach(() => { resetRender(); server.value = stored; server.answer = { ok: true, version: 4 } satisfies CorrectionAnswer; server.sent = []; server.read = null; calls.closed = 0; calls.saved = 0; calls.refused = 0; });

const signed = { ...stored, valueOriginal: '<5', valueNormalised: null, unitNormalised: null };
const pick = async (id: string) => { await press(id); };

describe('STORY-114 correcting a signed result (Android)', () => {
  it('STORY-114 the value page says "Not on the chart" and speaks the sign in words', async () => {
    server.value = signed; await draw();
    expect(has('value-nochart')).toBe(true);
    expect(String(el('value-read').props.accessibilityLabel)).toContain('trends.words.under 5 mg/dL');
    expect(has('correct-sign')).toBe(false);
  });
  it('STORY-114 the sign is chosen between the number and the unit; the field holds the number only', async () => {
    server.value = signed; await draw(); await press('value-correct');
    expect(el('correct-field').props.value).toBe('5');
    expect(el('correct-sign-lt').props.selected).toBe(true);
    expect(el('correct-sign-none').props.selected).toBe(false);
    expect(el('correct-sign-lt').props.spoken).toBe('changes.sign.ltSpoken');
    expect(has('correct-sign-lte')).toBe(false);
    expect(el('correct-now').props.spoken).toContain('trends.words.under 5 mg/dL');
  });
  it('STORY-114 "< 5" to 8: the sign is kept, no number to draw is sent', async () => {
    server.value = signed; await draw(); await press('value-correct');
    await type('correct-field', '8'); await press('correct-next'); await pick('reason-option-read_wrong'); await press('reason-save');
    expect(server.sent as CorrectionRequest[]).toEqual([expect.objectContaining({ p_value_original: '<8', p_value_normalised: null, p_unit_normalised: null })]);
  });
  it('STORY-114 5 to "< 5", and a sign typed in the number field', async () => {
    server.value = { ...stored, valueOriginal: '5', valueNormalised: 5 }; await draw(); await press('value-correct');
    await type('correct-field', '<5'); await press('correct-next');
    expect(textOf(el('correct-field-error').children)).toBe('changes.numberOnly');
    await type('correct-field', '5'); await pick('correct-sign-lt'); await press('correct-next'); await pick('reason-option-read_wrong'); await press('reason-save');
    expect(server.sent as CorrectionRequest[]).toEqual([expect.objectContaining({ p_value_original: '<5', p_value_normalised: null })]);
  });
});

describe('STORY-114 a number printed with commas (Android)', () => {
  const save = async () => { await press('correct-next'); await pick('reason-option-read_wrong'); await press('reason-save'); };
  it.each([['> 1,000', '1,000', 'gt'], ['1,50,000', '1,50,000', 'none']])('STORY-114 "%s" opens with sign and number apart, and saved untouched says nothing changed', async (printed, number, sign) => {
    server.value = { ...stored, valueOriginal: printed, valueNormalised: sign === 'none' ? 150000 : null }; await draw(); await press('value-correct');
    expect(el('correct-field').props.value).toBe(number);
    expect(el(`correct-sign-${sign}`).props.selected).toBe(true);
    await press('correct-next');
    expect(textOf(el('correct-field-error').children)).toBe('changes.nothingChanged');
  });
  it.each([['1,50,000', '1,60,000', 160000], ['> 1,50,000', '>1,60,000', null]])('STORY-114 "%s" edited is sent as typed', async (printed, sentText, plain) => {
    server.value = { ...stored, valueOriginal: printed }; await draw(); await press('value-correct');
    await type('correct-field', '1,60,000'); await save();
    expect(server.sent as CorrectionRequest[]).toEqual([expect.objectContaining({ p_value_original: sentText, p_value_normalised: plain })]);
  });
  it('STORY-114 "1,5" is refused', async () => {
    await draw(); await press('value-correct'); await type('correct-field', '1,5'); await press('correct-next');
    expect(textOf(el('correct-field-error').children)).toBe('review.change.number');
    expect(server.sent).toEqual([]);
  });
});

describe('STORY-114 a result in words beside a printed reference, on the Correct screen (design section 125, Android)', () => {
  it('STORY-114 "Nil" with "Nil" shows no status chip and speaks none', async () => {
    server.value = { ...stored, valueOriginal: 'Nil', unitOriginal: null, valueNormalised: null, unitNormalised: null, refText: 'Nil', refRangeText: 'Nil', refLow: null, refHigh: null, flag: null };
    await draw();
    expect(has('value-read-status')).toBe(false);
    const spoken = String(el('value-read').props.accessibilityLabel);
    expect(spoken).toContain('review.read.checkedNoStatus'); // confirmed: no "Unverified" chip, so the sentence without it
    expect(spoken).not.toContain('status.');
  });
});

describe('STORY-114 correcting a result in words to another (Android)', () => {
  const nil = { ...stored, markerCode: 'URINE_PROTEIN', valueOriginal: 'Nil', unitOriginal: null, valueNormalised: null, unitNormalised: null, refText: 'Nil', refLow: null, refHigh: null, flag: null };
  const open = async () => { server.value = nil; await draw(); await press('value-correct'); };
  it('STORY-114 the field holds the word, with a keyboard for letters; no sign, and no unit where none is printed', async () => {
    await open();
    expect(el('correct-field').props.value).toBe('Nil');
    expect(el('correct-field').props.numeric).toBe(false);
    expect(has('correct-sign')).toBe(false);
    expect(has('correct-unit')).toBe(false);
  });
  it('STORY-114 "Nil" to "Trace" is sent with the reason, with no number', async () => {
    await open();
    await type('correct-field', 'Trace'); await press('correct-next'); await pick('reason-option-read_wrong'); await press('reason-save');
    expect(server.sent as CorrectionRequest[]).toEqual([expect.objectContaining({ p_value_original: 'Trace', p_unit_original: '', p_value_normalised: null, p_unit_normalised: null, p_marker_code: 'URINE_PROTEIN', p_reason_code: 'read_wrong' })]);
  });
  it('STORY-114 a stored word opens letters and has no "Type a word instead"', async () => {
    await open();
    expect(el('correct-field').props.numeric).toBe(false);
    expect(has('correct-word')).toBe(false);
  });
  it('STORY-114 a stored number opens the number pad, with the button between the field and the sign', async () => {
    await draw(); await press('value-correct');
    expect(el('correct-field').props.numeric).toBe(true);
    const ids: string[] = [];
    const walk = (list: (Node | string)[]) => { for (const n of list) { if (typeof n === 'string') continue; if (typeof n.props.testID === 'string') ids.push(n.props.testID); walk(n.children); } };
    walk(tree);
    expect(ids.indexOf('correct-word')).toBeGreaterThan(ids.indexOf('correct-field'));
    expect(ids.indexOf('correct-word')).toBeLessThan(ids.indexOf('correct-sign'));
    expect(el('correct-word').props).toMatchObject({ kind: 'text', compact: true, label: 'changes.typeWord' });
  });
  it('STORY-114 what is neither a word nor a number is refused', async () => {
    await open();
    await type('correct-field', 'maybe'); await press('correct-next');
    expect(textOf(el('correct-field-error').children)).toBe('changes.wordOnly');
    expect(server.sent).toEqual([]);
  });
  it('STORY-114 "Nil" to a number: the sign and unit appear, the unit is required, and the number is sent', async () => {
    await open();
    await type('correct-field', '0.5');
    expect(has('correct-sign')).toBe(true);
    expect(has('correct-unit')).toBe(true);
    await press('correct-next');
    expect(textOf(el('correct-field-error').children)).toContain('review.change.unitMismatch');
    await pick('correct-unit-mg/dL'); await press('correct-next'); await pick('reason-option-read_wrong'); await press('reason-save');
    expect(server.sent as CorrectionRequest[]).toEqual([expect.objectContaining({ p_value_original: '0.5', p_unit_original: 'mg/dL', p_value_normalised: 0.5, p_unit_normalised: 'mg/dL' })]);
  });
  it('STORY-114 a number read as "0" to "Nil"', async () => {
    server.value = { ...nil, valueOriginal: '0', unitOriginal: 'mg/dL', valueNormalised: 0, unitNormalised: 'mg/dL' }; await draw(); await press('value-correct');
    expect(el('correct-field').props.numeric).toBe(true);
    const node = { focus: vi.fn(), blur: vi.fn() };
    (el('correct-field').props.inputRef as { current: unknown }).current = node;
    await type('correct-field', '1');
    await press('correct-word');
    expect(el('correct-field').props.numeric).toBe(false);
    expect(el('correct-field').props.value).toBe('1');
    expect(node.focus).toHaveBeenCalledTimes(1);
    expect(has('correct-word')).toBe(false);
    await type('correct-field', 'maybe'); await press('correct-next');
    expect(textOf(el('correct-field-error').children)).toBe('changes.wordOnly');
    await type('correct-field', 'Nil');
    expect(has('correct-sign')).toBe(false);
    await press('correct-next'); await pick('reason-option-read_wrong'); await press('reason-save');
    expect(server.sent as CorrectionRequest[]).toEqual([expect.objectContaining({ p_value_original: 'Nil', p_unit_original: 'mg/dL', p_value_normalised: null, p_unit_normalised: null })]);
  });
});

describe('STORY-014 "Part of the row is hidden" on the Correct screen (design section 147, Android)', () => {
  const picture = (list: (Node | string)[]): Node | null => { for (const n of list) { if (typeof n === 'string') continue; if (typeof n.props.onHidden === 'function') return n; const f = picture(n.children); if (f) return f; } return null; };
  const ids = (list: (Node | string)[]): string[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(typeof n.props.testID === 'string' ? [n.props.testID] : []), ...ids(n.children)]));
  it('STORY-014 on the first step it stands under the value block, above "Correct this value"', async () => {
    await draw();
    (picture(tree)!.props.onHidden as (h: boolean) => void)(true); await draw();
    const order = ids(tree);
    expect(order.indexOf('review-crop-hidden')).toBeGreaterThan(order.indexOf('value-read-value'));
    expect(order.indexOf('review-crop-hidden')).toBeLessThan(order.indexOf('value-correct'));
  });
  it('STORY-014 on "Correct this value" the line stays with the picture', async () => {
    await draw(); await press('value-correct');
    expect(picture(tree)).toBeNull();
  });
});
