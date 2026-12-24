// STORY-057 AC5 (Android): the page view of a report whose stored file is of an unknown version says "update the app" and asks for no file, page or value. Synthetic data only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FamilyApi } from '@fhr/core';
import { renderSettled, resetRender, type Node } from './helpers/mini-render.ts';
import type { Pictures } from '../src/review/pictures.ts';

vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en-IN' } }) }));
vi.mock('../src/reports/ReportPage.tsx', () => ({ ReportPage: 'report-page' }));
const asked = vi.hoisted(() => ({ values: 0, pages: 0 }));
vi.mock('../src/review/api.ts', () => ({ reviewApi: { ofReport: async () => { asked.values++; return { ok: true, values: [] }; } } }));
vi.mock('../src/review/pictures.ts', () => ({ PictureError: class extends Error {}, createPictures: () => null }));

const { ReportPageHost } = await import('../src/reports/ReportPageHost.tsx');

const pictures = { wholePage: async () => { asked.pages++; return { uri: 'file:///private/page.png', privateDir: '/private' }; }, leave: () => {}, dispose: async () => {} } as unknown as Pictures;
const doc = { id: 'd1', profileId: 'mine', typeKey: 'lab_report', documentDate: null, lab: null, doctor: null, uploadedBy: 'me', createdAt: '2026-06-15T00:00:00Z', deletedAt: null, pageCount: 3, removedPageCount: 0, notOptimised: false, handwritten: false, isPdf: true, unknownVersion: true };
const api = {
  loadReport: async () => ({ ok: true, report: doc }),
  loadReportValues: async () => { asked.values++; return { ok: true, rows: [] }; },
  loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: 'me', group_id: 'g', role: 'owner', own_profile_id: 'mine' }], profiles: [{ id: 'mine', full_name: 'Synthetic Person', date_of_birth: '1980-01-01', account_id: 'me', managed_by: null, approved_at: '2026-01-01' }] }),
} as unknown as FamilyApi;
const token = async () => 'x.eyJzdWIiOiJtZSJ9.x';

describe('STORY-057 AC5 the page view and an unknown version (Android)', () => {
  beforeEach(() => { resetRender(); Object.assign(asked, { values: 0, pages: 0 }); });

  it('STORY-057 AC5 says to update the app and asks for no page and no value', async () => {
    const tree = await renderSettled(<ReportPageHost documentId="d1" pageNo={1} rowId="v1" api={api} token={token} pictures={pictures} renew={() => {}} online onBack={() => {}} />);
    expect(((tree[0] as Node).props.state as { k: string }).k).toBe('update');
    expect(asked).toEqual({ values: 0, pages: 0 });
  });
});
