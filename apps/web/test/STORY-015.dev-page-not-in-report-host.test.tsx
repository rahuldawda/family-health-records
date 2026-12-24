// STORY-015 AC3 (design section 96, Low): the host tells an address past the last page from a report that is gone. Synthetic data only.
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
const state = async (pageNo: number) => { const n = byTestId(await renderSettled(host(pageNo)), 'report-page-gone'); return n?.props.children as string | undefined; };

describe('STORY-015 AC3 an address past the last page', () => {
  beforeEach(() => { visit.endReportVisit(); resetRender(); world.made.length = 0; });
  it.each([9999, 0])('STORY-015 AC3 page %i: "not in this report", and no file is asked for', async (n) => {
    expect(await state(n)).toBe('reports.page.notInReport');
    expect(world.made).toHaveLength(0);
  });
});
