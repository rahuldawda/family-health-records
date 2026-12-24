// STORY-025 AC-5: an upload that never finished (status `uploading`) is not a report: it is not listed, has no year, does not open, is not counted before leaving and is not named by Activity.
// The stand-in applies the filters the client sends, as PostgREST does. Synthetic data only.
import { describe, expect, it } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

const row = (id: string, status: string, date: string) => ({ id, profile_id: 'p1', uploaded_by: 'a1', doc_type: 'lab_report', doc_date: date, created_at: `${date}T00:00:00Z`, deleted_at: null, status, mime_type: 'application/pdf', encryption_version: 0 });
const DOCS = [row('done', 'ready', '2026-05-01'), row('half', 'uploading', '2019-04-01')];

function api() {
  const fetchFn = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    let rows: Record<string, unknown>[] = url.pathname.endsWith('/documents') ? DOCS : [];
    for (const [col, f] of url.searchParams) {
      if (f === 'is.null') rows = rows.filter((r) => r[col] === null);
      else if (f.startsWith('neq.')) rows = rows.filter((r) => r[col] !== f.slice(4));
      else if (f.startsWith('eq.')) rows = rows.filter((r) => r[col] === f.slice(3));
      else if (f.startsWith('in.(')) rows = rows.filter((r) => f.slice(4, -1).split(',').includes(String(r[col])));
    }
    return new Response(JSON.stringify(rows), { status: 200 });
  }) as typeof fetch;
  return createFamilyApi({ url: 'https://synthetic.invalid', publishableKey: 'synthetic', fetchFn });
}

describe('STORY-025 AC-5 an upload that never finished is not a report', () => {
  it('STORY-025 AC-5 it is not in the list', async () => {
    const r = await api().loadReportsPage('t', { profileIds: ['p1'], limit: 50 });
    expect(r.ok && r.docs.map((d) => d.id)).toEqual(['done']);
  });
  it('STORY-025 AC-5 it gives no year and is not counted among the older reports', async () => {
    const r = await api().loadReportYears('t', { profileIds: ['p1'] });
    expect(r.ok && r.years).toEqual(['2026']);
  });
  it('STORY-025 AC-5 it does not open by its address: the same answer as a report that is gone', async () => {
    const r = await api().loadReport('t', 'half');
    expect(r.ok && r.report).toBeNull();
  });
  it('STORY-025 AC-5 Activity gets no state for it', async () => {
    const r = await api().loadReportStates('t', ['done', 'half']);
    expect(r.ok && [...r.states.keys()]).toEqual(['done']);
  });
  it('STORY-025 AC-5 it is not in the report counts shown before leaving', async () => {
    const r = await api().loadLeaveRows('t');
    expect(r.ok && r.documents).toEqual([{ profile_id: 'p1', uploaded_by: 'a1' }]);
  });
});
