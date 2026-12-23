// STORY-015 (S5-B10, security plan R3.1 and R4.3; review of 0463c0af SR1 to SR3): the page view asks for a page only of this report and only while someone is signed in, and drops what it holds. Synthetic data only.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FamilyApi } from '@fhr/core';
import { byTestId, renderSettled, resetRender } from './helpers/mini-render.ts';

const world = vi.hoisted(() => ({ made: [] as { asked: number[]; dropped: boolean }[], token: 'x.eyJzdWIiOiJtZSJ9.x' as string | null }));
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('../src/Heading.tsx', () => ({ PageTitle: 'h1' }));
vi.mock('../src/DisclaimerFooter.tsx', () => ({ DisclaimerFooter: 'footer' }));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'img' }));
vi.mock('../src/upload/DocumentUpdateApp.tsx', () => ({ DocumentUpdateApp: 'div' }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { ofReport: async () => ({ ok: true, values: [] }) } }));
vi.mock('../src/review/pictures.ts', () => ({
  PictureError: class extends Error {},
  createPictures: () => {
    const p = { asked: [] as number[], dropped: false };
    world.made.push(p);
    return { wholePage: async (_d: string, n: number) => { p.asked.push(n); return { src: 'data:image/png;base64,AAAA', pageCount: 3 }; }, dispose: () => { p.dropped = true; } };
  },
}));

const { ReportPageHost } = await import('../src/reports/ReportPageHost.tsx');
const visit = await import('../src/reports/visit.ts');

const doc = { id: 'd1', profileId: 'mine', typeKey: 'lab_report', documentDate: null, lab: null, doctor: null, uploadedBy: 'me', createdAt: '2026-06-15T00:00:00Z', deletedAt: null, pageCount: 3, removedPageCount: 0, notOptimised: false, handwritten: false, isPdf: true };
const api = {
  loadReport: async () => ({ ok: true, report: doc }),
  loadReportValues: async () => ({ ok: true, rows: [] }),
  loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: 'me', group_id: 'g', role: 'owner', own_profile_id: 'mine' }], profiles: [{ id: 'mine', full_name: 'Synthetic Person', date_of_birth: '1980-01-01', account_id: 'me', managed_by: null, approved_at: '2026-01-01' }] }),
} as unknown as FamilyApi;
const token = async () => world.token;
const host = (pageNo: number, overlay = false) => <ReportPageHost documentId="d1" pageNo={pageNo} rowId={null} api={api} token={token} online look="standard" onBack={() => {}} overlay={overlay} />;
const press = (tree: Parameters<typeof byTestId>[0], id: string) => (byTestId(tree, id)!.props.onClick as () => void)();
const asked = () => world.made.flatMap((p) => p.asked);

describe('STORY-015 the page view asks for no more than it should', () => {
  beforeEach(() => { visit.endReportVisit(); resetRender(); world.made.length = 0; world.token = 'x.eyJzdWIiOiJtZSJ9.x'; });

  it('STORY-015 a page past the last one is "gone": no file is asked for and no picture drawn', async () => {
    const tree = await renderSettled(host(9999));
    expect(byTestId(tree, 'report-page-gone')).not.toBeNull();
    expect(byTestId(tree, 'report-page-region')).toBeNull();
    expect(world.made).toHaveLength(0);
  });

  it('STORY-015 page 0 is "gone" too', async () => {
    expect(byTestId(await renderSettled(host(0)), 'report-page-gone')).not.toBeNull();
    expect(world.made).toHaveLength(0);
  });

  it('STORY-015 the last page itself is drawn', async () => {
    const tree = await renderSettled(host(3));
    expect(byTestId(tree, 'report-page-region')).not.toBeNull();
    expect(asked()).toEqual([3]);
  });

  it('STORY-015 with no session the next page is not shown and what was held is dropped', async () => {
    const root = host(1);
    press(await renderSettled(root), 'report-page-bigger');
    world.token = null;
    press(await renderSettled(root), 'report-page-next');
    const tree = await renderSettled(root);
    expect(byTestId(tree, 'report-page-error')).not.toBeNull();
    expect(byTestId(tree, 'report-page-region')).toBeNull();
    expect(asked()).toEqual([1]);
    expect(world.made.every((p) => p.dropped)).toBe(true);
  });

  it('STORY-015 over a chart, a redraw of the app keeps the one visit: the next page asks for no new file', async () => {
    const root = host(1, true);
    await renderSettled(root);
    visit.leaveReportVisit(null); // what App does on every render while the route is Trends
    press(await renderSettled(root), 'report-page-next');
    await renderSettled(root);
    expect(world.made).toHaveLength(1);
    expect(asked()).toEqual([1, 2]);
    visit.endReportVisit();
    expect(world.made[0]!.dropped).toBe(true);
  });

  it('STORY-015 a refused session or sign-out wipes the held report too', () => {
    const main = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
    expect(main).toMatch(/wipeCache: async \(\) => \{[^}]*endReportVisit\(\);/);
  });
});
