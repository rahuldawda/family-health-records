// STORY-114 (Android unit): the Correct sheet of a number beside a printed range the app cannot read shows and says no status. Synthetic.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CorrectionValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const server = vi.hoisted(() => ({ value: null as unknown }));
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
vi.mock('../src/corrections/api.ts', () => ({ correctionsApi: { read: async () => ({ ok: true, value: server.value }), correct: async () => ({ ok: true, version: 4 }) } }));

const { CorrectionSheet } = await import('../src/corrections/CorrectionSheet.tsx');

const stored = {
  id: '11111111-1111-4111-8111-111111111111', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'Total Cholesterol', markerCode: 'CHOL_TOTAL', valueOriginal: '182', unitOriginal: 'mg/dL', valueNormalised: 182, unitNormalised: 'mg/dL',
  refRangeText: 'Desirable < 200', refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'confirmed', version: 1, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14',
} as unknown as CorrectionValue;

let tree: (Node | string)[] = [];
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
beforeEach(() => { resetRender(); server.value = stored; });

describe('STORY-114 a number beside a printed range the app cannot read, on the Correct sheet (Android)', () => {
  it('STORY-114 no status chip and no status spoken; the printed range stays', async () => {
    tree = await renderSettled(<CorrectionSheet valueId={stored.id} personName="Asha" token={async () => 'token'} online corrected={false} onClose={() => {}} onSaved={() => {}} onRefused={() => {}} />);
    expect(textOf(el('value-read-range').children)).toContain('Desirable');
    expect(byTestId(tree, 'value-read-status')).toBeNull();
    const spoken = String(el('value-read').props.accessibilityLabel);
    expect(spoken).toContain('review.read.checkedNoStatus');
    expect(spoken).not.toMatch(/status\.noRange/);
  });
});
