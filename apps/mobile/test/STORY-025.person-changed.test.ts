// STORY-025 AC-5, security Low (23 Dec 2026): the selected person can change without a tap (the people are read again and the stored choice no longer resolves to the same person). The list for the new
// person starts in an effect, so the frame before it must not show the old person's rows. The real ReportsContent and core list run; hooks are plain cells and effects run after the frame is inspected.
// Synthetic data only.
import { describe, expect, it, vi } from 'vitest';
import { createReportsList } from '@fhr/core';

const h = vi.hoisted(() => ({ at: 0, cells: [] as { v?: unknown; deps?: unknown[] | undefined }[], effects: [] as (() => void)[], list: null as unknown }));
vi.mock('react', async (original) => {
  const changed = (a: unknown[] | undefined, b: unknown[] | undefined) => !a || !b || b.some((x, i) => !Object.is(x, a[i]));
  return {
    ...(await original<typeof import('react')>()),
    useState: (init: unknown) => { const c = (h.cells[h.at++] ??= { v: init }); return [c.v, (n: unknown) => { c.v = n; }]; },
    useRef: (init: unknown) => (h.cells[h.at++] ??= { v: { current: init } }).v,
    useMemo: (make: () => unknown) => make(),
    useContext: () => null,
    useEffect: (fn: () => void, deps?: unknown[]) => { const i = h.at++; if (!h.cells[i] || changed(h.cells[i]!.deps, deps)) h.effects.push(fn); h.cells[i] = { deps }; },
    useSyncExternalStore: (_s: unknown, get: () => unknown) => get(),
  };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({
  useWindowDimensions: () => ({ width: 360, height: 640, scale: 1, fontScale: 1 }),
  View: 'View', Text: 'Text', ScrollView: 'ScrollView', Pressable: 'Pressable', Modal: 'Modal',
  StyleSheet: { create: <T,>(s: T) => s, hairlineWidth: 1 },
  AccessibilityInfo: { setAccessibilityFocus() {} }, findNodeHandle: () => null,
}));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}), useScale: () => ({ calm: false, title: {}, heading: {}, body: {}, label: {} }), Body: 'Text', Button: 'Pressable', Title: 'Text' }));
vi.mock('../src/person/PersonBar.tsx', () => ({ PersonBar: 'View', PersonLoadState: 'View', WhoseLoaded: 'View' }));
vi.mock('../src/reports/hooks.ts', () => ({ useReportsList: () => h.list }));
vi.mock('../src/reports/YearSheet.tsx', () => ({ YearSheet: 'View' }));
const { ReportsContent } = await import('../src/reports/ReportsTab.tsx');
const props = { api: {} as never, token: async () => 'x', online: true, frame: 'scroll' as const, choice: null as never, role: 'member' as const, onOpenReport: () => {} };

const doc = (id: string, profileId: string) => ({ id, profileId, uploadedBy: null, typeKey: 'lab_report' as const, documentDate: '2026-06-14', lab: null, doctor: null, createdAt: '2026-06-15T00:00:00Z', labels: [], handwritten: false, isPdf: true, notOptimised: false, pageCount: 1, removedPageCount: 0, deletedAt: null });
const people = [{ id: 'pa', name: 'Asha Synthetic' }, { id: 'pb', name: 'Bina Synthetic' }];
let selected = 'pa';
const choiceState = { status: 'ready' as const, people, stored: null, ownId: 'pa' };
const choice = { state: () => choiceState, subscribe: () => () => {}, resolve: () => ({ personId: selected, everyone: false }) } as never;

props.choice = choice;

/** The ids of the report rows in a returned element tree. */
function rows(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) { for (const n of node) rows(n, out); return out; }
  if (node === null || typeof node !== 'object') return out;
  const p = (node as { props?: { r?: { id: string }; children?: unknown } }).props;
  if (p?.r) out.push(p.r.id);
  return rows(p?.children, out);
}

describe('STORY-025 AC-5 the person changes by itself', () => {
  it('STORY-025 AC-5 the frame before the new list starts shows none of the old person\'s reports', async () => {
    h.list = createReportsList({
      page: async (i) => ({ ok: true, docs: [doc(`report-of-${i.profileIds![0]}`, i.profileIds![0]!)], hasMore: false }),
      years: async () => ({ ok: true, years: ['2026'] }),
      values: async () => ({ ok: true, rows: [] }),
    });
    const frame = () => { h.at = 0; const tree = ReportsContent(props); const run = () => { for (const f of h.effects.splice(0)) f(); }; return { tree, run }; };
    frame().run();
    await new Promise((r) => setTimeout(r, 0));
    const shown = frame();
    shown.run();
    expect(rows(shown.tree)).toEqual(['report-of-pa']);

    selected = 'pb'; // not a tap: nothing loads yet
    const between = frame();
    expect(rows(between.tree)).toEqual([]);
    between.run();
    await new Promise((r) => setTimeout(r, 0));
    expect(rows(frame().tree)).toEqual(['report-of-pb']);
  });
});
