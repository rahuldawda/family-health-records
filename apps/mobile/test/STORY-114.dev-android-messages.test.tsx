// STORY-114, Android: what is on screen after Save and Next, and an expired session. The sheet runs core's real store; views answer where they are. Made-up values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CorrectionAnswer, CorrectionRequest, CorrectionValue } from '@fhr/core';
import { byTestId, renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const server = vi.hoisted(() => ({ y: 400, scrolls: [] as number[], focused: 0, value: null as unknown, answer: null as unknown, sent: [] as unknown[], read: null as null | (() => unknown) }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${Object.values(o).join(' ')}` : k) }) }));
vi.mock('react-native', async () => {
  const { createElement, forwardRef } = await vi.importActual<typeof import('react')>('react');
  const host = (name: string, handle: () => object) => forwardRef((p: Record<string, unknown>, ref) => { if (ref) (ref as { current: unknown }).current = handle(); return createElement(name, p, p.children as never); });
  const View = host('View', () => ({ measureLayout: (_within: unknown, ok: (x: number, y: number) => void) => ok(0, server.y) }));
  const ScrollView = host('ScrollView', () => ({ scrollTo: (to: { y: number }) => { server.scrolls.push(to.y); } }));
  return { View, ScrollView, Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', Modal: 'Modal', AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, findNodeHandle: () => null };
});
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
vi.mock('../src/upload/focus.ts', () => ({ focusNode: () => { server.focused++; } }));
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

beforeEach(() => { server.y = 400; server.scrolls = []; server.focused = 0; resetRender(); server.value = stored; server.answer = { ok: true, version: 4 } satisfies CorrectionAnswer; server.sent = []; server.read = null; calls.closed = 0; calls.saved = 0; calls.refused = 0; });

const content = () => el('value-content');
const layout = async () => { (content().props.onLayout as () => void)(); await draw(); };
const wait = () => new Promise((r) => setTimeout(r, 5));
const failedSave = async (answer: CorrectionAnswer, readBack?: () => unknown) => {
  await draw(); await toWhy(); await press('reason-option-read_wrong');
  server.answer = answer; server.read = readBack ?? null; server.scrolls = []; server.focused = 0;
  await press('reason-save'); await wait();
};

describe('STORY-114 what a Save or Next says is on screen (design review, section 113)', () => {
  it.each([
    ['reason-failed', { ok: false, kind: 'invalid_transition' } as CorrectionAnswer, undefined],
    ['reason-unsure', { ok: false, kind: 'no_answer' } as CorrectionAnswer, () => ({ ok: false, code: 'offline' })],
    ['reason-limit', { ok: false, kind: 'rate_limited' } as CorrectionAnswer, undefined],
    ['reason-refused', { ok: false, kind: 'not_allowed' } as CorrectionAnswer, undefined],
  ])('STORY-114 %s: the sheet scrolls to it, moves TalkBack there once, and does it again when the picture arrives late', async (id, answer, readBack) => {
    await failedSave(answer, readBack);
    expect(has(id)).toBe(true);
    expect(el(id).props.quiet).toBe(true); // focus speaks it; a live region as well would say it twice
    expect(server.scrolls.at(-1)).toBe(400);
    expect(server.focused).toBe(1);
    server.y = 700; await layout();
    expect(server.scrolls.at(-1)).toBe(700);
    expect(server.focused).toBe(1);
  });
  it('STORY-114 once the person scrolls, the sheet no longer pulls back', async () => {
    await failedSave({ ok: false, kind: 'rate_limited' });
    (el('value-scroll').props.onScrollBeginDrag as () => void)();
    server.scrolls = []; server.y = 700; await layout();
    expect(server.scrolls).toEqual([]);
  });
  it('STORY-114 "Choose a reason." and the field error after Next are scrolled to as well', async () => {
    await draw(); await press('value-correct'); server.scrolls = []; await press('correct-next'); await wait();
    expect(server.scrolls.at(-1)).toBe(400 - 96); // the field above its error stays in view
    await type('correct-field', '124'); await press('correct-next'); server.scrolls = []; await press('reason-save'); await wait();
    expect(server.scrolls.at(-1)).toBe(400);
  });
});

describe('STORY-114 an expired session (security CA3)', () => {
  it('STORY-114 a 401 on Save reads as "not saved" for a signed-out session: no "you can\'t change", and "Correct" stays', async () => {
    const { createCorrectionsApi } = await vi.importActual<typeof import('@fhr/core')>('@fhr/core');
    const real = createCorrectionsApi({ url: 'https://example.invalid', publishableKey: 'k', fetchFn: (async () => new Response('{"message":"JWT expired"}', { status: 401 })) as typeof fetch });
    const answer = await real.correct('token', { p_value_id: stored.id } as CorrectionRequest);
    expect(answer).toEqual({ ok: false, kind: 'signed_out' });
    await failedSave(answer);
    expect(has('reason-failed')).toBe(true);
    expect(has('reason-refused')).toBe(false);
    expect(calls.refused).toBe(0);
    await systemBack(); await systemBack();
    expect(has('value-correct')).toBe(true);
  });
});

describe('STORY-114 design review lows', () => {
  it('STORY-114 "Value corrected." is spoken once: by focus alone', async () => {
    await draw(); await toWhy(); await press('reason-option-read_wrong');
    server.read = () => ({ ok: true, value: { ...stored, valueOriginal: '124', version: 4 } }); server.focused = 0;
    await press('reason-save'); await wait();
    expect(el('changes-done').props.quiet).toBe(true);
    expect(el('value-title').props.focus).toBeFalsy();
    expect(server.focused).toBe(1);
  });
  it('STORY-114 an unclear status is not spoken as "No range on report"', async () => {
    server.value = { ...stored, valueOriginal: '<150', flag: null };
    await draw();
    expect(String(el('value-read').props.accessibilityLabel)).toContain('status.unclear');
  });
  it('STORY-114 while saving, "Back" is off', async () => {
    await draw(); await toWhy(); await press('reason-option-read_wrong');
    server.answer = new Promise(() => {});
    await press('reason-save');
    expect(el('value-back').props.disabled).toBe(true);
  });
});
