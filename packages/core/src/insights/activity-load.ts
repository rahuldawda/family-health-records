// S5-B9 (STORY-071 AC3, AC5): one page of Activity with the report entries worded. The rows come through RLS; the reports and people the entries name are read the same way, so a
// report the reader may not see is never told apart from a purged one (the person decides: an unseen person is "someone", not a link and not "Deleted"). Both apps call this.
import type { FamilyApi, FamilyResult } from '../family-api.ts';
import { buildActivity, type ActivityEntryView, type FamilyView } from '../family-view.ts';

export async function loadActivityPage(api: FamilyApi, token: string, f: FamilyView, i: { limit: number; before?: string }): Promise<FamilyResult<{ entries: ActivityEntryView[]; hasMore: boolean; last: string | undefined }>> {
  const r = await api.loadActivityRows(token, i);
  if (!r.ok) return r;
  const ids = [...new Set(r.rows.flatMap((x) => (x.document_id ? [x.document_id] : [])))];
  const states = ids.length > 0 ? await api.loadReportStates(token, ids) : null;
  if (states && !states.ok) return states;
  const names = new Map(f.people.map((p) => [p.id, p.name]));
  const entries = buildActivity(r.rows, f.nameOfAccount, { personName: (id) => names.get(id) ?? null, reports: states?.states ?? new Map(), ownProfileOf: f.ownProfileOf });
  return { ok: true, entries, hasMore: r.hasMore, last: r.rows[r.rows.length - 1]?.at };
}
