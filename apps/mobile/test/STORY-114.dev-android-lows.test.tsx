// STORY-114, Android: what is in view after "Back" from the whole page, and under a field's error at large text. The sheet runs core's real store; views answer where they are. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CorrectionAnswer, CorrectionValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, unmount, type Node } from './helpers/mini-render.ts';

const Stub = 'Pressable' as unknown as (p: object) => null;
const server = vi.hoisted(() => ({ y: 400, scrolls: [] as number[], focused: 0, value: null as unknown, answer: null as unknown, sent: [] as unknown[], read: null as null | (() => unknown), to: [] as unknown[] }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${Object.values(o).join(' ')}` : k) }) }));
vi.mock('react-native', async () => {
  const { createElement, forwardRef } = await vi.importActual<typeof import('react')>('react');
  const host = (name: string, handle: () => object) => forwardRef((p: Record<string, unknown>, ref) => { if (ref) (ref as { current: unknown }).current = handle(); return createElement(name, p, p.children as never); });
  // the group of a field and its error starts above the error itself
  const View = forwardRef((p: Record<string, unknown>, ref) => { if (ref) (ref as { current: unknown }).current = { name: p.testID, measureLayout: (_w: unknown, ok: (x: number, y: number) => void) => ok(0, p.testID === 'correct-field-group' || p.testID === 'reason-text-group' ? 250 : server.y) }; return createElement('View', p, p.children as never); });
  const ScrollView = host('ScrollView', () => ({ scrollTo: (to: { y: number }) => { server.scrolls.push(to.y); } }));
  return { View, ScrollView, Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', Modal: 'Modal', AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, findNodeHandle: () => null };
});
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/keyboard-safe.tsx', () => ({ KeyboardSafe: 'View' }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, body: { fontSize: 16, lineHeight: 24 } }), BackButton: 'Pressable', Banner: 'View', Body: 'Text', Button: (p: { testID?: string; focusRef?: (n: unknown) => void }) => { p.focusRef?.({ name: p.testID, measureLayout: (_w: unknown, ok: (x: number, y: number) => void) => ok(0, 900) }); return <Stub {...p} />; }, RadioRow: 'Pressable', Title: 'Text' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'View' }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'View' }));
vi.mock('../src/RangeStatus.tsx', () => ({ RangeStatus: 'View', StatusChip: 'View' }));
vi.mock('../src/review/fields.tsx', () => ({ ChoiceRow: 'View', ErrorLine: 'Text', ReviewField: 'TextInput' }));
// "Open full page" is handed to CropPicture (`extra`), so the stand-in draws it
vi.mock('../src/review/parts.tsx', () => ({ CropPicture: (p: { extra?: unknown }) => p.extra ?? null, useCrop: () => ({ k: 'ready', pic: { uri: 'file://made-up', privateDir: 'd', row: null } }) }));
vi.mock('../src/review/pictures.ts', () => ({ createPictures: () => ({ dispose: async () => {} }) }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: {} }));
vi.mock('../src/upload/focus.ts', () => ({ focusNode: (_d: unknown, node: { name?: string }) => { server.focused++; server.to.push(node?.name); } }));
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

beforeEach(() => { server.to = []; server.y = 400; server.scrolls = []; server.focused = 0; resetRender(); server.value = stored; server.answer = { ok: true, version: 4 } satisfies CorrectionAnswer; server.sent = []; server.read = null; calls.closed = 0; calls.saved = 0; calls.refused = 0; });

const wait = () => new Promise((r) => setTimeout(r, 5));
const layout = async () => { (el('value-content').props.onLayout as () => void)(); await draw(); };

describe('STORY-114 "Back" from the whole page while a message is on the sheet (design review, Android lows)', () => {
  it('STORY-114 the button that opened the page gets TalkBack focus and is in view; the message is not scrolled to again', async () => {
    await draw(); await press('value-correct'); await press('correct-next'); await wait();
    await press('correct-crop-whole');
    expect(has('value-page')).toBe(true);
    unmount('Steps'); // the page replaced the step on screen
    server.scrolls = []; server.to = [];
    await systemBack(); await wait(); await layout();
    expect(has('correct-field-error')).toBe(true);
    expect(server.to).toEqual(['correct-crop-whole']);
    expect(server.scrolls.length).toBeGreaterThan(0);
    expect(new Set(server.scrolls)).toEqual(new Set([900 - 96]));
  });
});

describe('STORY-114 a field and its error at large text', () => {
  it('STORY-114 the sheet scrolls to the top of the field with its label, whatever their height', async () => {
    await draw(); await press('value-correct'); server.scrolls = []; await press('correct-next'); await wait();
    expect(server.scrolls.at(-1)).toBe(250);
    expect(server.to.at(-1)).not.toBe('correct-field-group'); // TalkBack still goes to the error
  });
  it('STORY-114 the same for "Something else"', async () => {
    await draw(); await press('value-correct'); await type('correct-field', '124'); await press('correct-next');
    await press('reason-option-other'); await type('reason-text', 'ab'); server.scrolls = []; await press('reason-save'); await wait();
    expect(has('reason-text-error')).toBe(true);
    expect(server.scrolls.at(-1)).toBe(250);
  });
});
