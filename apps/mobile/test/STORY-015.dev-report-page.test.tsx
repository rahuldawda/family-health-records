// STORY-015 (S5-B10 on Android, security plan R3.1 and R4.3; the rules of review SR1 and SR2): the page view asks for a page only of this report and only while someone is signed in,
// and drops what it holds. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FamilyApi } from '@fhr/core';
import { renderSettled, resetRender, type Node } from './helpers/mini-render.ts';
import type { Pictures } from '../src/review/pictures.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('../src/reports/ReportPage.tsx', () => ({ ReportPage: 'report-page' }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { ofReport: async () => ({ ok: true, values: [] }) } }));
const talk = vi.hoisted(() => ({ focused: [] as number[] }));
vi.mock('react-native', () => ({ Modal: 'modal', View: 'View', useColorScheme: () => 'light', findNodeHandle: () => 7, AccessibilityInfo: { setAccessibilityFocus: (h: number) => { talk.focused.push(h); } } }));
vi.mock('../src/review/pictures.ts', () => ({
  PictureError: class extends Error { kind = 'failed'; },
  // as the real one: nothing is drawn after dispose()
  createPictures: () => {
    let gone = false;
    return { wholePage: async () => { if (gone) throw new Error('dropped'); return { uri: 'file:///private/page.png', privateDir: '/private' }; }, leave: () => {}, dispose: async () => { gone = true; } };
  },
}));

const { ReportPageHost } = await import('../src/reports/ReportPageHost.tsx');
const { SeeOnReport } = await import('../src/reports/SeeOnReport.tsx');

const world = { token: 'x.eyJzdWIiOiJtZSJ9.x' as string | null, asked: [] as number[], dropped: 0 };
const pictures = {
  wholePage: async (_d: string, n: number) => { world.asked.push(n); return { uri: 'file:///private/page.png', privateDir: '/private' }; },
  leave: () => {},
  dispose: async () => { world.dropped++; },
} as unknown as Pictures;

const doc = { id: 'd1', profileId: 'mine', typeKey: 'lab_report', documentDate: null, lab: null, doctor: null, uploadedBy: 'me', createdAt: '2026-06-15T00:00:00Z', deletedAt: null, pageCount: 3, removedPageCount: 0, notOptimised: false, handwritten: false, isPdf: true };
const api = {
  loadReport: async () => ({ ok: true, report: doc }),
  loadReportValues: async () => ({ ok: true, rows: [] }),
  loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: 'me', group_id: 'g', role: 'owner', own_profile_id: 'mine' }], profiles: [{ id: 'mine', full_name: 'Synthetic Person', date_of_birth: '1980-01-01', account_id: 'me', managed_by: null, approved_at: '2026-01-01' }] }),
} as unknown as FamilyApi;
const token = async () => world.token;
const host = (pageNo: number) => <ReportPageHost documentId="d1" pageNo={pageNo} rowId={null} api={api} token={token} pictures={pictures} renew={() => {}} online onBack={() => {}} />;
const page = (tree: (Node | string)[]) => tree[0] as Node;
/** the page inside the window over a report or a chart */
const theirPage = (tree: (Node | string)[]): Node => { const at = (n: Node | string): Node | undefined => (typeof n === 'string' ? undefined : n.type === 'report-page' ? n : n.children.map(at).find(Boolean)); return tree.map(at).find(Boolean)!; };
const shown = async (root: ReturnType<typeof host>) => (page(await renderSettled(root)).props.state as { k: string }).k;

describe('STORY-015 the Android page view asks for no more than it should', () => {
  beforeEach(() => { resetRender(); Object.assign(world, { token: 'x.eyJzdWIiOiJtZSJ9.x', asked: [], dropped: 0 }); });

  it('STORY-015 a page past the last one, or before the first, is "gone": no file is asked for', async () => {
    expect(await shown(host(9999))).toBe('gone');
    resetRender();
    expect(await shown(host(0))).toBe('gone');
    expect(world.asked).toEqual([]);
  });

  it('STORY-015 the last page itself is drawn', async () => {
    expect(await shown(host(3))).toBe('ready');
    expect(world.asked).toEqual([3]);
  });

  it('STORY-015 with no session the next page is not shown and what was held is dropped', async () => {
    const root = host(1);
    const first = page(await renderSettled(root));
    world.token = null;
    (first.props.onPage as (n: number) => void)(2);
    expect(await shown(root)).toBe('error');
    expect(world.asked).toEqual([1]);
    expect(world.dropped).toBe(1);
  });

  it('STORY-015 after a missing session, "Try again" shows the page without leaving the report', async () => {
    const root = <SeeOnReport documentId="d1" pageNo={1} valueId={null} api={api} token={token} online onClose={() => {}} />;
    const inside = async () => theirPage(await renderSettled(root));
    const first = await inside();
    world.token = null;
    (first.props.onPage as (n: number) => void)(2);
    const refused = await inside();
    expect((refused.props.state as { k: string }).k).toBe('error');
    world.token = 'x.eyJzdWIiOiJtZSJ9.x';
    (refused.props.onRetry as () => void)();
    expect(((await inside()).props.state as { k: string }).k).toBe('ready');
  });

  it('STORY-015 closing the window over a chart puts TalkBack focus back on the pressed "See on report"', async () => {
    let closed = 0;
    const root = <SeeOnReport documentId="d1" pageNo={1} valueId={null} api={api} token={token} online onClose={() => { closed++; }} returnTo={{}} />;
    const inside = theirPage(await renderSettled(root));
    (inside.props.onBack as () => void)();
    await new Promise((done) => setTimeout(done, 150));
    expect([closed, talk.focused]).toEqual([1, [7]]);
  });
});
