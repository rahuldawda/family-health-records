// STORY-010 AC-4 and STORY-009 (qa-lead, 24 Dec 2026), Android: the same-file check failed but the same content was found: the content warning is shown, not "could not check", and Save waits. Synthetic only.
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

describe('STORY-010 a failed same-file check does not hide a content match (Android)', () => {
  it('STORY-010 AC-4 shows the content warning, not "could not check", and saves nothing on Save', async () => {
    const s = screen(match, { duplicates: { ok: false } });
    expect(await s.node('upload-repeat-content')).toBeDefined();
    expect(await s.node('upload-repeat-failed')).toBeUndefined();
    await s.call('upload-save', 'onPress');
    expect(onSave).not.toHaveBeenCalled();
  });
  it('STORY-009 with no content match the failed file check is still said, and Save works', async () => {
    const s = screen(none, { duplicates: { ok: false } });
    expect(await s.node('upload-repeat-failed')).toBeDefined();
    await s.call('upload-save', 'onPress');
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
