// STORY-114 AC1, AC3, AC5, AC8, AC14 and OD-037, Android (qa-lead acceptance): "Correct" from a report's value list, and the sheet keeping a sign a sign. The real hosts and core's real
// store run against a fake server. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CorrectionAnswer, CorrectionRequest, CorrectionValue, ReviewValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ role: 'owner', own: 'p-1', values: [] as unknown[], value: null as unknown, answer: null as unknown, sent: [] as unknown[] }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${Object.values(o).join(' ')}` : k) }) }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', TextInput: 'TextInput', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal', AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, findNodeHandle: () => null }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/keyboard-safe.tsx', () => ({ KeyboardSafe: 'View' }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: { fontSize: 16, lineHeight: 24 }, heading: {} }), BackButton: 'Pressable', Banner: 'View', Body: 'Text', Button: 'Pressable', RadioRow: 'Pressable', Title: 'Text' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'View' }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'View', StatusChip: 'View' }));
vi.mock('../src/reports/Pill.tsx', () => ({ Pill: 'View' }));
vi.mock('../src/review/fields.tsx', () => ({ ChoiceRow: 'View', ErrorLine: 'Text', ReviewField: 'TextInput' }));
vi.mock('../src/review/parts.tsx', () => ({ CropPicture: 'View', useCrop: () => ({ k: 'loading' }) }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }) }));
vi.mock('../src/upload/focus.ts', () => ({ focusNode: () => {} }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { ofReport: async () => ({ ok: true, values: world.values }) } }));
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: {
  read: async () => ({ ok: true, value: world.value }),
  correct: async (_t: string, req: unknown) => { world.sent.push(req); return world.answer; },
  correctedIds: async () => new Set<string>(),
} }));
vi.mock('@fhr/core', async (load) => ({ ...(await load<typeof import('@fhr/core')>()), accountIdFromToken: () => 'me', buildFamily: () => ({ role: world.role, people: [{ id: world.own, isYou: true }] }) }));

const { ReportValuesHost } = await import('../src/reports/ReportValuesHost.tsx');
const { CorrectionSheet } = await import('../src/corrections/CorrectionSheet.tsx');
const { clearReviewAccess } = await import('../src/review/access.ts');

const ID = '11111111-1111-4111-8111-111111111111';
const listed = (o: Partial<ReviewValue> = {}): ReviewValue => ({ id: ID, documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'LDL', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: '< 100', refLow: null, refHigh: 100, flag: 'H', origin: 'parser', status: 'confirmed', ...o });
const stored = (printed: string): CorrectionValue => {
  const plain = /^\d/.test(printed);
  return { ...listed({ valueOriginal: printed, valueNormalised: plain ? Number(printed) : null, unitNormalised: plain ? 'mg/dL' : null }), version: 3, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14', sourceDeleted: false } as unknown as CorrectionValue;
};

let tree: (Node | string)[] = [];
let element: () => React.JSX.Element;
const draw = async () => { tree = await renderSettled(element()); };
const has = (id: string) => byTestId(tree, id) !== null;
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const press = async (id: string) => { (el(id).props.onPress as () => void)(); await draw(); };
const type = async (id: string, x: string) => { (el(id).props.onChangeText as (s: string) => void)(x); await draw(); };

const token = async () => 'token';
const list = (o: { online?: boolean } = {}) => () => <ReportValuesHost documentId="d-1" api={{ loadFamilyRows: async () => ({ ok: true }) } as never} personId="p-1" personName="Asha" token={token} online={o.online ?? true} line={null} date="14 Jun 2026" inTrash={false} onSee={() => {}} />;
const sheet = () => <CorrectionSheet valueId={ID} personName="Asha" token={token} online corrected={false} onClose={() => {}} onSaved={() => {}} onRefused={() => {}} />;
const openCorrect = async (printed: string) => { world.value = stored(printed); element = sheet; await draw(); await press('value-correct'); };
const save = async () => { await press('correct-next'); await press('reason-option-read_wrong'); await press('reason-save'); };
const sent = () => (world.sent as CorrectionRequest[]).map((r) => [r.p_value_original, r.p_value_normalised]);

beforeEach(() => { resetRender(); clearReviewAccess(); world.role = 'owner'; world.own = 'p-1'; world.values = [listed()]; world.answer = { ok: true, version: 4 } satisfies CorrectionAnswer; world.sent = []; });

describe('STORY-114 AC1, AC8 "Correct" on a value in a report\'s list (Android)', () => {
  it.each([['owner', 'p-9', true], ['caregiver', 'p-9', true], ['member', 'p-1', true], ['member', 'p-9', false], ['viewer', 'p-1', false], ['viewer', 'p-9', false]])('STORY-114 %s, own person %s, report of p-1: %s', async (role, own, may) => {
    world.role = role; world.own = own; element = list(); await draw();
    expect(has(`report-value-change-${ID}`)).toBe(may);
  });
  it('STORY-114 a value still waiting has none, and offline it is off', async () => {
    world.values = [listed({ status: 'pending' })]; element = list(); await draw();
    expect(has(`report-value-change-${ID}`)).toBe(false);
    resetRender(); world.values = [listed()]; element = list({ online: false }); await draw();
    expect(el(`report-value-change-${ID}`).props.disabled).toBe(true);
  });
});

describe('STORY-114 AC3, AC5 the correct screen (Android)', () => {
  it('STORY-114 the fields start with what the app has; the printed range has no field', async () => {
    await openCorrect('142');
    expect(el('correct-field').props.value).toBe('142');
    expect(el('correct-sign-none').props.selected).toBe(true);
    expect(has('correct-range-note')).toBe(true);
    expect(has('correct-range')).toBe(false);
  });
  it('STORY-114 without a reason nothing is sent and what was typed stays', async () => {
    await openCorrect('142'); await type('correct-field', '87'); await press('correct-next'); await press('reason-save');
    expect(world.sent).toEqual([]);
    expect(textOf(el('reason-error').children)).toBe('changes.reasonMissing');
    await press('reason-option-read_wrong'); await press('reason-save');
    expect(sent()).toEqual([['87', 87]]);
  });
});

describe('STORY-114 AC14 a sign stays a sign (Android)', () => {
  it('STORY-114 "< 5" to 5: "No sign" is chosen on purpose', async () => {
    await openCorrect('< 5'); await press('correct-sign-none'); await save();
    expect(sent()).toEqual([['5', 5]]);
  });
  it('STORY-114 5 to "< 5": no plain number is sent', async () => {
    await openCorrect('5'); await press('correct-sign-lt'); await save();
    expect(sent()).toEqual([['<5', null]]);
  });
  it('STORY-114 "< 5" to "< 8": the sign is kept without touching it', async () => {
    await openCorrect('< 5'); await type('correct-field', '8'); await save();
    expect(sent()).toEqual([['<8', null]]);
  });
  it('STORY-114 "<8" typed in the number field is refused, never read as 8', async () => {
    await openCorrect('5'); await type('correct-field', '<8'); await press('correct-next');
    expect(textOf(el('correct-field-error').children)).toBe('changes.numberOnly');
    expect(has('reason-save')).toBe(false);
    expect(world.sent).toEqual([]);
  });
});
