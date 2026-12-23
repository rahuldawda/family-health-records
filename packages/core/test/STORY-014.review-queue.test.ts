// STORY-014 AC-1 and AC-3 (S5-A11): the queue behind "Values to check": which values wait, in which order, what each report row counts, skip and resume. Plan: docs/testing/s5/S5-A11.md (AC-1 rows); contract sections 0, 2, 3, 5.
// O1 (owner decision, 22 Dec 2026): confident values from digital PDFs are auto-accepted above the floors, so only values BELOW the floor are `pending` and reach this queue. The `auto_accepted` rows below are never listed, never counted.
// Module under test: packages/core/src/review/queue.ts (exported through packages/core/src/review/index.ts)
//   buildQueue(values: ReviewValue[], docs: ReviewDoc[], { personId }) -> { reports: ReportRow[]; items: ReviewValue[]; counts: { waiting; checked; reports; unreadable } }
//     reports: only reports with at least one waiting value, newest first (doc_date desc, created_at desc, id desc; undated last); each { documentId, date, total, checked, waiting }
//       checked = the report's confirmed + rejected values, waiting = its pending values, total = checked + waiting; auto_accepted values are in neither (nothing to check)
//     items: the waiting values: report order, then page_no, then bbox y, then bbox x, then id; a value with no page or no box comes last in its report or page
//   skip(skipped: string[], id) -> string[]; withSkipped(items, skipped) -> items with the skipped ones moved to the end, in the order skipped; progressOf(queue, valueId) -> { n, total, left } | null; firstOfReport(items, documentId) -> item | null
//   isUnreadable(value): no dictionary test, or no value as printed (VR-4)
// The sentences ("25 values to check in 2 reports") are the catalogue's, tested where they are drawn (apps/*/test/STORY-014.value-review.test.tsx).
import { describe, expect, it } from 'vitest';
import { buildQueue, firstOfReport, isUnreadable, progressOf, skip, withSkipped, type ReviewDoc, type ReviewValue } from '../src/review/index.ts';

const ME = 'p-asha'; const OTHER = 'p-ravi';
let n = 0;
const doc = (id: string, o: Partial<ReviewDoc> = {}): ReviewDoc => ({ id, status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z', ...o });
const val = (documentId: string | null, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: `v-${String(++n).padStart(4, '0')}`, documentId, profileId: ME, pageNo: 1, bbox: [0.1, 0.5, 0.8, 0.03], rawText: 'Synthetic row', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL',
  valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending', ...o,
});
const many = (documentId: string, count: number, o: Partial<ReviewValue> = {}) => Array.from({ length: count }, () => val(documentId, o));
const build = (values: ReviewValue[], docs: ReviewDoc[], personId = ME) => buildQueue(values, docs, { personId });

describe('STORY-014 AC-1 which values wait', () => {
  it('STORY-014 AC-1 only pending values of ready, not trashed reports of the chosen person are listed; auto_accepted (O1: confident, already on the charts), confirmed and rejected values never are', () => {
    const docs = [doc('d1'), doc('d-trash', { deletedAt: '2026-12-01T00:00:00Z' }), doc('d-up', { status: 'uploading' })];
    const keep = [val('d1'), val('d1')];
    const values = [
      ...keep,
      val('d1', { status: 'auto_accepted' }), val('d1', { status: 'auto_accepted' }), val('d1', { status: 'confirmed' }), val('d1', { status: 'rejected' }),
      val('d-trash'), val('d-up'), val('d1', { profileId: OTHER }), val(null),
    ];
    const q = build(values, docs);
    expect(q.items.map((i) => i.id)).toEqual(keep.map((k) => k.id));
    expect(q.counts).toMatchObject({ waiting: 2, checked: 2, reports: 1 });
    expect(q.reports).toEqual([{ documentId: 'd1', date: '2026-06-14', total: 4, checked: 2, waiting: 2 }]);
  });
  it('STORY-014 AC-1 O1: a report whose values were all accepted by the app has nothing to check and is not listed at all', () => {
    const q = build(many('d1', 10, { status: 'auto_accepted' }), [doc('d1')]);
    expect(q.reports).toEqual([]); expect(q.items).toEqual([]); expect(q.counts).toMatchObject({ waiting: 0, checked: 0, reports: 0 });
  });
  it('STORY-014 AC-1 O1: a report with 10 accepted and 2 doubtful values lists only the 2 doubtful ones; the accepted ones are not counted as total, checked or waiting', () => {
    const doubtful = many('d1', 2);
    const q = build([...many('d1', 10, { status: 'auto_accepted' }), ...doubtful], [doc('d1')]);
    expect(q.items.map((i) => i.id)).toEqual(doubtful.map((d) => d.id));
    expect(q.reports).toEqual([{ documentId: 'd1', date: '2026-06-14', total: 2, checked: 0, waiting: 2 }]);
    expect(q.counts).toMatchObject({ waiting: 2, checked: 0, reports: 1 });
  });
  it('STORY-014 AC-1 a report in Trash drops its values from the queue; restoring it (deletedAt null again) brings them back', () => {
    const vs = many('d1', 3);
    expect(build(vs, [doc('d1', { deletedAt: '2026-12-01T00:00:00Z' })]).items).toEqual([]);
    expect(build(vs, [doc('d1')]).items).toHaveLength(3);
  });
  it('STORY-014 AC-1 the values of another person never appear, whichever report they sit in, and never count in the report row', () => {
    const q = build([...many('d1', 2), ...many('d1', 2, { profileId: OTHER }), ...many('d1', 1, { profileId: OTHER, status: 'confirmed' })], [doc('d1')]);
    expect(q.items).toHaveLength(2);
    expect(q.reports[0]).toMatchObject({ total: 2, checked: 0, waiting: 2 });
    expect(build(many('d1', 2, { profileId: OTHER }), [doc('d1')]).items).toEqual([]);
  });
  it('STORY-014 AC-1 a value of a report the reader cannot see (no document row) is not listed, and a value with no report is not listed', () => {
    expect(build([...many('d-missing', 2), val(null)], [doc('d1')]).items).toEqual([]);
  });
  it('STORY-014 AC-1 an empty world is an empty queue with zero counts, not an error', () => {
    expect(build([], [])).toMatchObject({ reports: [], items: [], counts: { waiting: 0, checked: 0, reports: 0 } });
  });
});

describe('STORY-014 AC-1 the order', () => {
  it('STORY-014 AC-1 newest report first (date, then upload time, then id); an undated report last', () => {
    const docs = [doc('d-old', { docDate: '2025-01-05' }), doc('d-undated', { docDate: null, createdAt: '2026-12-20T00:00:00Z' }), doc('d-new-a', { docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }),
      doc('d-new-b', { docDate: '2026-06-14', createdAt: '2026-06-16T10:00:00Z' }), doc('d-tie-1', { docDate: '2026-03-01', createdAt: '2026-03-02T00:00:00Z' }), doc('d-tie-2', { docDate: '2026-03-01', createdAt: '2026-03-02T00:00:00Z' })];
    const q = build(docs.flatMap((d) => many(d.id, 1)), docs);
    expect(q.reports.map((r) => r.documentId)).toEqual(['d-new-b', 'd-new-a', 'd-tie-2', 'd-tie-1', 'd-old', 'd-undated']);
    expect(q.items.map((i) => i.documentId)).toEqual(q.reports.map((r) => r.documentId));
    expect(q.reports.at(-1)!.date).toBeNull();
  });
  it('STORY-014 AC-1 inside a report: page, then print order (top to bottom by the box y, then left to right by x); a value with no box or no page comes last of its page or report', () => {
    const a = val('d1', { pageNo: 2, bbox: [0.5, 0.2, 0.3, 0.03] }); const b = val('d1', { pageNo: 1, bbox: [0.1, 0.7, 0.3, 0.03] }); const c = val('d1', { pageNo: 1, bbox: [0.1, 0.2, 0.3, 0.03] });
    const d = val('d1', { pageNo: 1, bbox: [0.6, 0.2, 0.3, 0.03] }); const e = val('d1', { pageNo: 1, bbox: null }); const f = val('d1', { pageNo: null, bbox: null }); const g = val('d1', { pageNo: 2, bbox: [0.1, 0.2, 0.3, 0.03] });
    const q = build([a, b, c, d, e, f, g], [doc('d1')]);
    // page 1: y 0.2 (x 0.1 then 0.6), y 0.7, then the one with no box; page 2: y 0.2 (x 0.1 then 0.5); then the one with no page
    expect(q.items.map((i) => i.id)).toEqual([c.id, d.id, b.id, e.id, g.id, a.id, f.id]);
  });
  it('STORY-014 AC-1 the order does not depend on the order the values arrive in (shuffled input, same queue)', () => {
    const vs = [...many('d1', 6, { bbox: null }), val('d1', { pageNo: 3, bbox: [0.2, 0.1, 0.1, 0.02] }), val('d1', { pageNo: 1, bbox: [0.2, 0.9, 0.1, 0.02] }), ...many('d2', 3)];
    const docs = [doc('d1'), doc('d2', { docDate: '2026-05-03' })];
    const one = build(vs, docs).items.map((i) => i.id);
    expect(build([...vs].reverse(), docs).items.map((i) => i.id)).toEqual(one);
    expect(build([...vs.slice(4), ...vs.slice(0, 4)], [...docs].reverse()).items.map((i) => i.id)).toEqual(one);
  });
  it('STORY-014 AC-1 reports are not interleaved: every value of the newest report comes before any value of an older one', () => {
    const q = build([...many('d2', 3), ...many('d1', 3)], [doc('d1'), doc('d2', { docDate: '2026-05-03' })]);
    expect(q.items.map((i) => i.documentId)).toEqual(['d1', 'd1', 'd1', 'd2', 'd2', 'd2']);
  });
});

describe('STORY-014 AC-1 what a report row counts (the numbers behind "3 of 18 checked" and "9 checked, 25 left")', () => {
  const REPORTS = [doc('d1', { docDate: '2026-06-14' }), doc('d2', { docDate: '2026-05-03' })];
  /** d1: 18 values of which 3 checked (15 wait); d2: 16 values of which 6 checked (10 wait): 25 left in all, 9 checked */
  const world = () => build([...many('d1', 15), ...many('d1', 2, { status: 'confirmed' }), ...many('d1', 1, { status: 'rejected' }), ...many('d2', 10), ...many('d2', 6, { status: 'confirmed' })], REPORTS);
  it('STORY-014 AC-1 the totals: 18 values with 3 checked, 16 with 6 checked; 25 waiting, 9 checked, 2 reports', () => {
    const q = world();
    expect(q.reports).toEqual([{ documentId: 'd1', date: '2026-06-14', total: 18, checked: 3, waiting: 15 }, { documentId: 'd2', date: '2026-05-03', total: 16, checked: 6, waiting: 10 }]);
    expect(q.counts).toMatchObject({ waiting: 25, checked: 9, reports: 2 });
  });
  it("STORY-014 AC-1 progress of a waiting value: its place in the report counts the checked ones ('Value 4 of 18 in this report. 25 left in all.')", () => {
    const q = world();
    const first = firstOfReport(q.items, 'd1')!;
    expect(progressOf(q, first.id)).toEqual({ n: 4, total: 18, left: 25 });
    expect(progressOf(q, firstOfReport(q.items, 'd2')!.id)).toEqual({ n: 7, total: 16, left: 25 });
    expect(progressOf(q, 'v-unknown')).toBeNull();
  });
  it('STORY-014 AC-1 the contract example: 18 values with 3 checked and 22 waiting elsewhere reads "Value 4 of 18 ... 37 left in all"', () => {
    const q = build([...many('d1', 15), ...many('d1', 3, { status: 'confirmed' }), ...many('d2', 22)], REPORTS);
    expect(progressOf(q, firstOfReport(q.items, 'd1')!.id)).toEqual({ n: 4, total: 18, left: 37 });
  });
  it('STORY-014 AC-1 after an answer the numbers move by one: the same rows with one more confirmed give "Value 5 of 18" and 24 left', () => {
    const vs = [...many('d1', 15), ...many('d1', 3, { status: 'confirmed' })];
    const before = build(vs, [doc('d1')]);
    const answered = vs.map((v) => (v.id === before.items[0]!.id ? { ...v, status: 'confirmed' as const } : v));
    const after = build(answered, [doc('d1')]);
    expect(progressOf(before, before.items[0]!.id)).toEqual({ n: 4, total: 18, left: 15 });
    expect(progressOf(after, after.items[0]!.id)).toEqual({ n: 5, total: 18, left: 14 });
    expect(after.counts).toMatchObject({ waiting: 14, checked: 4 });
  });
  it('STORY-014 AC-1 a report whose last value was just answered leaves the list and its checked count leaves the visit totals, as the server would give them', () => {
    const only = many('d1', 1);
    const done = build(only.map((v) => ({ ...v, status: 'confirmed' as const })), [doc('d1')]);
    expect(done.reports).toEqual([]); expect(done.counts).toMatchObject({ waiting: 0, reports: 0 });
  });
  it('STORY-014 AC-1 values the reader could not read count in `unreadable` (VR-4): no dictionary test, or no printed value', () => {
    const q = build([val('d1'), val('d1', { markerCode: null }), val('d1', { markerCode: 'NOT_A_MARKER' }), val('d1', { valueOriginal: null }), val('d1', { valueOriginal: '  ' })], [doc('d1')]);
    expect(q.counts.unreadable).toBe(4);
    expect(isUnreadable(val('d1'))).toBe(false); expect(isUnreadable(val('d1', { markerCode: null }))).toBe(true);
  });
});

describe('STORY-014 AC-3 skip and AC-1 resume', () => {
  it('STORY-014 AC-3 skip writes nothing and moves the value to the end of this visit: withSkipped puts it last, the counts and the report rows do not change', () => {
    const q = build([...many('d1', 3), ...many('d2', 2)], [doc('d1'), doc('d2', { docDate: '2026-05-03' })]);
    const first = q.items[0]!;
    const skipped = skip([], first.id);
    expect(skipped).toEqual([first.id]);
    expect(withSkipped(q.items, skipped).map((i) => i.id)).toEqual([...q.items.slice(1), first].map((i) => i.id));
    expect(q.counts.waiting).toBe(5);
  });
  it('STORY-014 AC-3 skipping a second value puts it behind the first skipped; skipping the same value again moves it behind the others (once in the list)', () => {
    const q = build(many('d1', 4), [doc('d1')]);
    const [a, b] = [q.items[0]!.id, q.items[1]!.id];
    const s1 = skip(skip([], a), b);
    expect(s1).toEqual([a, b]);
    expect(withSkipped(q.items, s1).slice(-2).map((i) => i.id)).toEqual([a, b]);
    expect(skip(s1, a)).toEqual([b, a]);
  });
  it('STORY-014 AC-3 a skipped value is not stored: building the queue again from the same rows puts it first again, with nothing skipped', () => {
    const vs = many('d1', 3);
    const q = build(vs, [doc('d1')]);
    expect(withSkipped(q.items, skip([], q.items[0]!.id))[0]!.id).not.toBe(q.items[0]!.id);
    expect(build(vs, [doc('d1')]).items[0]!.id).toBe(q.items[0]!.id);
  });
  it('STORY-014 AC-3 skipping the only value keeps it waiting (it is still the one item); an id that is not in the queue changes nothing', () => {
    const q = build(many('d1', 1), [doc('d1')]);
    expect(withSkipped(q.items, skip([], q.items[0]!.id))).toHaveLength(1);
    expect(withSkipped(q.items, ['v-unknown']).map((i) => i.id)).toEqual(q.items.map((i) => i.id));
  });
  it('STORY-014 AC-1 resume: after two answers read back from the server the queue starts at the first value still waiting and says 2 checked (the place is the queue itself)', () => {
    const vs = many('d1', 5);
    const fresh = build(vs, [doc('d1')]);
    const later = build(vs.map((v, i) => (i < 2 ? { ...v, status: 'confirmed' as const } : v)), [doc('d1')]);
    expect(later.items[0]!.id).toBe(vs[2]!.id);
    expect(later.counts).toMatchObject({ waiting: 3, checked: 2 });
    expect(later.reports[0]).toMatchObject({ total: 5, checked: 2, waiting: 3 });
    expect(fresh.counts.checked).toBe(0);
  });
  it('STORY-014 AC-1 firstOfReport is the first value of that report (a report row opens VR-2 there), and null for a report with nothing waiting or an unknown one', () => {
    const q = build([...many('d1', 2), ...many('d2', 2)], [doc('d1'), doc('d2', { docDate: '2026-05-03' })]);
    expect(firstOfReport(q.items, 'd2')!.id).toBe(q.items.find((i) => i.documentId === 'd2')!.id);
    expect(firstOfReport(q.items, 'nope')).toBeNull();
    expect(firstOfReport([], 'd1')).toBeNull();
  });
});
