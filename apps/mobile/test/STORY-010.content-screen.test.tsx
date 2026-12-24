// STORY-010 AC-4 (Android): the check screen asks about the same content when a deciding field is left or chosen, never per key, and Save waits for the answer.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

const { announced } = vi.hoisted(() => ({ announced: vi.fn() }));
vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));
// every react-native component is a plain host element, so its handlers can be called
vi.mock('react-native', () => new Proxy({
  StyleSheet: { create: <T,>(s: T) => s, flatten: (s: unknown) => s }, Platform: { OS: 'android', select: (o: Record<string, unknown>) => o['android'] ?? o['default'] },
  useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 1 }), findNodeHandle: () => null,
  AccessibilityInfo: { announceForAccessibility: (words: string) => announced(words), setAccessibilityFocus: () => {} }, Keyboard: { dismiss: () => {}, addListener: () => ({ remove: () => {} }) }, __esModule: true,
} as Record<string, unknown>, { get: (t, k: string) => (k in t ? t[k] : typeof k !== 'string' || k === 'then' || k === 'default' ? undefined : k), has: () => true }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);

const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { contentAskOf, initialForm } = await import('@fhr/core');

const TODAY = '2026-12-23';
const suggestions = { type: 'lab_report', date: '2026-06-14', lab: 'City Lab', doctor: '', namedId: null };
const match = { ok: true as const, match: { lab: 'City Lab', date: '2026-06-14' } };
const none = { ok: true as const, match: null };
const find = (tree: (Node | string)[], id: string): Node | undefined => {
  for (const n of tree) { if (typeof n === 'string') continue; if (n.props['testID'] === id) return n; const c = find(n.children, id); if (c) return c; }
  return undefined;
};
const sameContent = vi.fn();
const onSave = vi.fn();
function screen(check: typeof match | typeof none | { ok: false }, extra: Record<string, unknown> = {}) {
  const of = contentAskOf(initialForm('asha', suggestions, TODAY, ['asha']), TODAY);
  const el = <UploadReview person="Asha" result={{ kind: 'made_smaller', beforeBytes: 2, afterBytes: 1, keptPages: 1, removedPages: 0 }} online saving={false} failed={false} onSave={onSave} onCancel={() => {}} onSkip={() => {}} duplicates={{ ok: true, matches: [] }} suggestions={suggestions as never} people={[{ id: 'asha', name: 'Asha' }]} personId="asha" onlyId={null} today={TODAY} sameContent={sameContent} firstContent={{ of, check }} {...extra} />;
  const draw = () => renderSettled(el);
  const node = async (id: string) => find(await draw(), id);
  const call = async (id: string, prop: string, ...args: unknown[]) => { (((await node(id))!.props[prop]) as (...a: unknown[]) => void)(...args); };
  return { node, call, tree: draw };
}

beforeEach(() => { resetRender(); announced.mockReset(); sameContent.mockReset().mockResolvedValue(match); onSave.mockReset(); });

describe('STORY-010 AC-4 Android: the check screen', () => {
  it('STORY-010 opens with the warning found while reading, asks nothing again, and holds Save', async () => {
    const s = screen(match);
    expect(await s.node('upload-repeat-content')).toBeDefined();
    await s.call('upload-save', 'onPress');
    expect(onSave).not.toHaveBeenCalled();
    expect(sameContent).not.toHaveBeenCalled();
  });
  it('STORY-010 typing the lab asks nothing; leaving the field asks', async () => {
    const s = screen(none);
    await s.call('upload-lab', 'onChangeText', 'Other Lab');
    await s.node('upload-lab');
    expect(sameContent).not.toHaveBeenCalled();
    await s.call('upload-lab', 'onBlur');
    expect(sameContent).toHaveBeenCalledWith({ personId: 'asha', docType: 'lab_report', docDate: '2026-06-14', lab: 'Other Lab' });
    expect(await s.node('upload-repeat-content')).toBeDefined();
  });
  it('STORY-010 Save pressed with the field still focused asks first and saves nothing', async () => {
    const s = screen(none);
    await s.call('upload-lab', 'onChangeText', 'Other Lab');
    await s.call('upload-save', 'onPress');
    expect(sameContent).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
  it('STORY-010 a failed check says so and Save works', async () => {
    const s = screen({ ok: false });
    expect(await s.node('upload-repeat-failed')).toBeDefined();
    await s.call('upload-save', 'onPress');
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});

async function changed() {
  let answer!: (c: unknown) => void;
  sameContent.mockImplementation(() => new Promise((r) => { answer = r; }));
  const s = screen(none);
  await s.call('upload-lab', 'onChangeText', 'Other Lab');
  await s.call('upload-lab', 'onBlur');
  return { ...s, answer: async (c: unknown) => { answer(c); await new Promise((r) => setTimeout(r, 0)); await s.node('upload-save'); await s.node('upload-save'); } };
}

describe('STORY-010 AC-4 Android: one press on Save is enough', () => {
  it.each([['no repeat', none]])('STORY-010 pressed during the check, then %s: saved once; the button says it is checking', async (_n, result) => {
    const s = await changed();
    await s.call('upload-save', 'onPress');
    expect((await s.node('upload-save'))!.props['accessibilityLabel'] ?? JSON.stringify(await s.node('upload-save'))).toContain('upload.repeat.checking');
    await s.call('upload-save', 'onPress');
    expect(onSave).not.toHaveBeenCalled();
    await s.answer(result);
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it('STORY-010 pressed during the check, then a failed check: nothing saved, the note shows, the second press saves', async () => {
    const s = await changed();
    await s.call('upload-save', 'onPress');
    await s.answer({ ok: false });
    expect(onSave).not.toHaveBeenCalled();
    expect(await s.node('upload-repeat-failed')).toBeDefined();
    await s.call('upload-save', 'onPress');
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it('STORY-010 "Save anyway" with the lab retyped and not left: checked first; only the warning agreed to counts', async () => {
    let answer!: (c: unknown) => void;
    sameContent.mockImplementation(() => new Promise((r) => { answer = r; }));
    const s = screen(match);
    await s.call('upload-lab', 'onChangeText', 'Other Lab');
    await s.call('upload-repeat-save', 'onPress');
    expect(sameContent).toHaveBeenCalledTimes(1);
    answer({ ok: true, match: { lab: 'Other Lab', date: '2026-06-14' } }); await new Promise((r) => setTimeout(r, 0)); await s.node('upload-save'); await s.node('upload-save');
    expect(onSave).not.toHaveBeenCalled();
    await s.call('upload-repeat-save', 'onPress');
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it('STORY-010 pressed during the check, then a repeat: nothing saved, the warning shows', async () => {
    const s = await changed();
    await s.call('upload-save', 'onPress');
    await s.answer(match);
    expect(onSave).not.toHaveBeenCalled();
    expect(await s.node('upload-repeat-content')).toBeDefined();
  });
  it('STORY-010 a field changed after the press drops it', async () => {
    const s = await changed();
    await s.call('upload-save', 'onPress');
    await s.call('upload-lab', 'onChangeText', 'Third Lab');
    await s.answer(none);
    expect(onSave).not.toHaveBeenCalled();
  });
});

const shown = (tree: (Node | string)[]): number => tree.reduce<number>((n, c) => n + (typeof c === 'string' ? (c.includes('upload.repeat.checking') ? 1 : 0) : shown(c.children)), 0);

describe('STORY-010 AC-4 Android: "Checking for repeats..." stands once', () => {
  it('STORY-010 while a press is kept: once on screen, announced once', async () => {
    const s = await changed();
    await s.call('upload-save', 'onPress');
    await s.call('upload-save', 'onPress');
    expect(shown(await s.tree())).toBe(1);
    expect(announced.mock.calls.filter((c) => c[0] === 'upload.repeat.checking')).toHaveLength(1);
  });
  it('STORY-010 while the same-file check runs again: once on screen', async () => {
    const s = screen(none, { checking: true });
    expect(shown(await s.tree())).toBe(1);
  });
});
