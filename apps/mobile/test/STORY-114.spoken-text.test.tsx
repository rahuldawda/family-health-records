// STORY-114, STORY-014 (Android unit): what TalkBack says on the Correct sheet, in the English strings. "unverified" is said exactly when the chip shows, once; "report range" once. Synthetic.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CorrectionValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const server = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async () => { const { createI18n: create } = await import('@fhr/i18n'); const t = create({ locale: 'en-IN' }).instance.t; return { useTranslation: () => ({ t }) }; });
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
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { read: async () => ({ ok: true, value: server.value }), correct: async () => ({ ok: true, version: 4 }) } }));

const { CorrectionSheet } = await import('../src/corrections/CorrectionSheet.tsx');

const stored = {
  id: '11111111-1111-4111-8111-111111111111', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'Total Cholesterol', markerCode: 'CHOL_TOTAL', valueOriginal: '182', unitOriginal: 'mg/dL', valueNormalised: 182, unitNormalised: 'mg/dL',
  refRangeText: '< 200', refLow: null, refHigh: 200, flag: null, origin: 'parser', status: 'confirmed', version: 1, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14',
} as unknown as CorrectionValue;

let tree: (Node | string)[] = [];
beforeEach(() => { resetRender(); });

const spoken = async (o: Partial<CorrectionValue>, corrected = false): Promise<string> => {
  server.value = { ...stored, ...o };
  tree = await renderSettled(<CorrectionSheet valueId={stored.id} personName="Asha" token={async () => 'token'} online corrected={corrected} onClose={() => {}} onSaved={() => {}} onRefused={() => {}} />);
  return String(byTestId(tree, 'value-read')!.props.accessibilityLabel);
};
// the stub chip takes `testId`
const chip = (nodes: (Node | string)[]): boolean => nodes.some((n) => typeof n !== 'string' && (n.props.testId === 'value-read-unverified' || chip(n.children)));
const times = (s: string, re: RegExp): number => s.match(new RegExp(re, 'gi'))?.length ?? 0;
const shapes: [string, Partial<CorrectionValue>, string][] = [
  ['a status and a range', {}, 'Total cholesterol 182 mg/dL, In range, report range < 200'],
  ['a status and no range', { refRangeText: null, refHigh: null }, 'Total cholesterol 182 mg/dL, No range on report'],
  ['no status', { refRangeText: 'Desirable < 200', refHigh: null }, 'Total cholesterol 182 mg/dL, report range Desirable < 200'],
];

describe('STORY-114 the spoken value on the Correct sheet (Android)', () => {
  it.each(shapes)('STORY-114 a confirmed value with %s is not spoken as unverified, as no chip shows', async (_n, o, want) => {
    const said = await spoken({ ...o, status: 'confirmed' });
    expect(chip(tree)).toBe(false);
    expect(said).toBe(want);
  });
  it.each(shapes)('STORY-114 an accepted value with %s says "unverified" once, as its chip shows', async (_n, o, want) => {
    const said = await spoken({ ...o, status: 'auto_accepted' });
    expect(chip(tree)).toBe(true);
    expect(said).toBe(`${want}, unverified`);
    expect(times(said, /unverified/)).toBe(1);
  });
  it('STORY-114 "Corrected" is still said after it', async () => {
    expect(await spoken({ status: 'auto_accepted' }, true)).toBe('Total cholesterol 182 mg/dL, In range, report range < 200, unverified, Corrected');
  });
});
