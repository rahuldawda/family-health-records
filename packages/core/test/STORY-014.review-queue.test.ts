// STORY-014 AC-1 (S5-A11): the queue behind "Values to check": which values wait, in which order, the sentences that count them, skip, resume. Plan: docs/testing/s5/S5-A11.md (AC-1 rows, "VR"); contract sections 0, 2, 3, 5.
// O1 (owner decision, 22 Dec 2026): confident values from digital PDFs are auto-accepted above the floors, so only values BELOW the floor are `pending` and reach this queue. The `auto_accepted` rows in these tests are never listed, never counted.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/review/queue.ts
//   type QueueValue = { id: string; profile_id: string; document_id: string | null; page_no: number | null; bbox: number[] | null /* x, y, width, height as stored */; verification_status: 'pending' | 'auto_accepted' | 'confirmed' | 'rejected' }
//   type QueueDoc   = { id: string; profile_id: string; status: 'uploading' | 'ready'; doc_date: string | null; created_at: string; deleted_at: string | null }
//   buildQueue(values, docs, { personId, today }) -> Queue = {
//     reports: Array<{ documentId: string; date: string | null; total: number; checked: number; waiting: number }>,   only reports with at least one waiting value, newest first (doc_date desc, created_at desc, id desc; undated last)
//     items: Array<{ id: string; documentId: string; pageNo: number | null }>,                                         the waiting values: report order, then page_no, then bbox y, then bbox x, then id; a value with no page or no box last in its report/page
//     skipped: string[],                                                                                                value ids skipped in this visit (empty from buildQueue)
//     counts: { waiting: number; checked: number; reports: number } }                                                   waiting = pending values listed; checked = confirmed and rejected values of the listed reports
//   A report row's `checked` = its confirmed and rejected values, `waiting` = its pending values, `total` = checked + waiting. `auto_accepted` values are in neither (nothing to check).
//   skip(queue, id) -> Queue                the item goes to the end of `items` (after every other waiting value), is added to `skipped`; nothing else changes (no counts change, nothing written)
//   answer(queue, id) -> Queue              the item leaves `items`; its report's checked + 1 and waiting - 1; the report leaves `reports` when nothing waits; counts follow; `skipped` no longer holds the id
//   firstWaiting(queue, documentId?) -> Item | null   the first item (of that report); null when none
//   afterAnswer(queue, documentId) -> 'next' | 'rest' | 'done'   called with the queue AFTER answer(): 'next' when the same report still waits, 'rest' when it is done and another report waits (VR-5), 'done' when nothing waits (VR-1 done state)
//   Words (each returns { key, values } for the i18n catalogue; the tests render them with createI18n and compare with the English of the contract):
//   sizeLine(counts) review.size; progressLine(queue, itemId) review.check.progress; reportProgressLine(row) review.report.progress; progressSummary(counts) review.progress; restCount(counts) review.rest.count; carryOn(counts) -> boolean
import { describe, expect, it } from 'vitest';
// the catalogue is read through the i18n package by a relative path: core does not depend on it, and this PR adds no dependency (SEC-A11-10)
import { createI18n } from '../../i18n/src/index.ts';
import { afterAnswer, answer, buildQueue, carryOn, firstWaiting, progressLine, progressSummary, reportProgressLine, restCount, sizeLine, skip, type QueueDoc, type QueueValue } from '../src/review/queue.ts';

const { instance } = createI18n({ locale: 'en-IN' });
const words = (w: { key: string; values?: Record<string, string | number> }) => instance.t(w.key, w.values ?? {}) as string;

const ME = 'p-asha'; const OTHER = 'p-ravi';
let n = 0;
const doc = (id: string, o: Partial<QueueDoc> = {}): QueueDoc => ({ id, profile_id: ME, status: 'ready', doc_date: '2026-06-14', created_at: '2026-06-15T10:00:00Z', deleted_at: null, ...o });
const val = (docId: string | null, o: Partial<QueueValue> = {}): QueueValue => ({ id: `v-${String(++n).padStart(4, '0')}`, profile_id: ME, document_id: docId, page_no: 1, bbox: [0.1, 0.5, 0.8, 0.03], verification_status: 'pending', ...o });
const many = (docId: string, count: number, o: Partial<QueueValue> = {}) => Array.from({ length: count }, () => val(docId, o));
const TODAY = '2026-12-22';

describe('STORY-014 AC-1 which values wait', () => {
  it('STORY-014 AC-1 only pending values of ready, not trashed reports of the chosen person are listed; auto_accepted (O1: confident, already on the charts), confirmed and rejected values never are', () => {
    const docs = [doc('d1'), doc('d-trash', { deleted_at: '2026-12-01T00:00:00Z' }), doc('d-up', { status: 'uploading' }), doc('d-other', { profile_id: OTHER })];
    const keep = [val('d1'), val('d1')];
    const values = [
      ...keep,
      val('d1', { verification_status: 'auto_accepted' }), val('d1', { verification_status: 'auto_accepted' }), val('d1', { verification_status: 'confirmed' }), val('d1', { verification_status: 'rejected' }),
      val('d-trash'), val('d-up'), val('d-other', { profile_id: OTHER }), val('d1', { profile_id: OTHER }), val(null),
    ];
    const q = buildQueue(values, docs, { personId: ME, today: TODAY });
    expect(q.items.map((i) => i.id)).toEqual(keep.map((k) => k.id));
    expect(q.counts).toEqual({ waiting: 2, checked: 2, reports: 1 });
    expect(q.reports).toEqual([{ documentId: 'd1', date: '2026-06-14', total: 4, checked: 2, waiting: 2 }]);
  });
  it('STORY-014 AC-1 O1: a report whose values were all accepted by the app has nothing to check and is not listed at all', () => {
    const q = buildQueue([...many('d1', 10, { verification_status: 'auto_accepted' })], [doc('d1')], { personId: ME, today: TODAY });
    expect(q.reports).toEqual([]); expect(q.items).toEqual([]); expect(q.counts).toEqual({ waiting: 0, checked: 0, reports: 0 });
  });
  it('STORY-014 AC-1 O1: a report with 10 accepted and 2 doubtful values lists only the 2 doubtful ones and says "2 values to check in 1 report"', () => {
    const doubtful = many('d1', 2);
    const q = buildQueue([...many('d1', 10, { verification_status: 'auto_accepted' }), ...doubtful], [doc('d1')], { personId: ME, today: TODAY });
    expect(q.items.map((i) => i.id)).toEqual(doubtful.map((d) => d.id));
    expect(q.reports).toEqual([{ documentId: 'd1', date: '2026-06-14', total: 2, checked: 0, waiting: 2 }]);
    expect(words(sizeLine(q.counts))).toBe('2 values to check in 1 report');
  });
  it('STORY-014 AC-1 a report in Trash drops its values from the queue; restoring it (deleted_at null again) brings them back', () => {
    const vs = many('d1', 3);
    expect(buildQueue(vs, [doc('d1', { deleted_at: '2026-12-01T00:00:00Z' })], { personId: ME, today: TODAY }).items).toEqual([]);
    expect(buildQueue(vs, [doc('d1')], { personId: ME, today: TODAY }).items).toHaveLength(3);
  });
  it('STORY-014 AC-1 the values of another person never appear, whichever report they sit in', () => {
    const q = buildQueue([...many('d1', 2), ...many('d1', 2, { profile_id: OTHER })], [doc('d1')], { personId: ME, today: TODAY });
    expect(q.items).toHaveLength(2);
    expect(buildQueue(many('d1', 2, { profile_id: OTHER }), [doc('d1')], { personId: ME, today: TODAY }).items).toEqual([]);
  });
});

describe('STORY-014 AC-1 the order', () => {
  it('STORY-014 AC-1 newest report first (doc_date, then created_at, then id); an undated report last', () => {
    const docs = [doc('d-old', { doc_date: '2025-01-05' }), doc('d-undated', { doc_date: null, created_at: '2026-12-20T00:00:00Z' }), doc('d-new-a', { doc_date: '2026-06-14', created_at: '2026-06-15T10:00:00Z' }),
      doc('d-new-b', { doc_date: '2026-06-14', created_at: '2026-06-16T10:00:00Z' }), doc('d-tie-1', { doc_date: '2026-03-01', created_at: '2026-03-02T00:00:00Z' }), doc('d-tie-2', { doc_date: '2026-03-01', created_at: '2026-03-02T00:00:00Z' })];
    const q = buildQueue(docs.flatMap((d) => many(d.id, 1)), docs, { personId: ME, today: TODAY });
    expect(q.reports.map((r) => r.documentId)).toEqual(['d-new-b', 'd-new-a', 'd-tie-2', 'd-tie-1', 'd-old', 'd-undated']);
    expect(q.items.map((i) => i.documentId)).toEqual(q.reports.map((r) => r.documentId));
    expect(q.reports.at(-1)!.date).toBeNull();
  });
  it('STORY-014 AC-1 inside a report: page, then print order (top to bottom by the box y, then left to right by x); a value with no box or no page comes last of its page or report', () => {
    const a = val('d1', { page_no: 2, bbox: [0.5, 0.2, 0.3, 0.03] }); const b = val('d1', { page_no: 1, bbox: [0.1, 0.7, 0.3, 0.03] }); const c = val('d1', { page_no: 1, bbox: [0.1, 0.2, 0.3, 0.03] });
    const d = val('d1', { page_no: 1, bbox: [0.6, 0.2, 0.3, 0.03] }); const e = val('d1', { page_no: 1, bbox: null }); const f = val('d1', { page_no: null, bbox: null }); const g = val('d1', { page_no: 2, bbox: [0.1, 0.2, 0.3, 0.03] });
    const q = buildQueue([a, b, c, d, e, f, g], [doc('d1')], { personId: ME, today: TODAY });
    // page 1: y 0.2 (x 0.1 then 0.6), y 0.7, then the one with no box; page 2: y 0.2 (x 0.1 then 0.5); then the one with no page
    expect(q.items.map((i) => i.id)).toEqual([c.id, d.id, b.id, e.id, g.id, a.id, f.id]);
  });
  it('STORY-014 AC-1 the order does not depend on the order the values arrive in (shuffled input, same queue)', () => {
    const vs = [...many('d1', 6, { bbox: null }), val('d1', { page_no: 3, bbox: [0.2, 0.1, 0.1, 0.02] }), val('d1', { page_no: 1, bbox: [0.2, 0.9, 0.1, 0.02] })];
    const one = buildQueue(vs, [doc('d1')], { personId: ME, today: TODAY }).items.map((i) => i.id);
    const two = buildQueue([...vs].reverse(), [doc('d1')], { personId: ME, today: TODAY }).items.map((i) => i.id);
    expect(two).toEqual(one);
  });
});

describe('STORY-014 AC-1 the sentences come from the counts, in the catalogue words', () => {
  const REPORTS = [doc('d1', { doc_date: '2026-06-14' }), doc('d2', { doc_date: '2026-05-03' })];
  /** d1: 18 values of which 3 checked (15 wait); d2: 10 values of which 6 checked (4 wait), plus 6 more waiting values to make 25 left in all */
  const world = () => {
    const vs = [...many('d1', 15), ...many('d1', 2, { verification_status: 'confirmed' }), ...many('d1', 1, { verification_status: 'rejected' }), ...many('d2', 10), ...many('d2', 6, { verification_status: 'confirmed' })];
    return buildQueue(vs, REPORTS, { personId: ME, today: TODAY });
  };
  it("STORY-014 AC-1 '25 values to check in 2 reports' and the singular '1 value to check in 1 report'", () => {
    const q = world();
    expect(q.counts).toEqual({ waiting: 25, checked: 9, reports: 2 });
    expect(words(sizeLine(q.counts))).toBe('25 values to check in 2 reports');
    expect(words(sizeLine({ waiting: 1, checked: 0, reports: 1 }))).toBe('1 value to check in 1 report');
    expect(words(sizeLine({ waiting: 5, checked: 0, reports: 1 }))).toBe('5 values to check in 1 report');
  });
  it("STORY-014 AC-1 'Value 4 of 18 in this report. 37 left in all.' reads the position, the report's total and what waits in all", () => {
    const q = world();
    // d1 has 18 values, 3 checked, so its first waiting value is "Value 4 of 18"; the 25 waiting are "25 left in all"
    const first = firstWaiting(q, 'd1')!;
    expect(words(progressLine(q, first.id))).toBe('Value 4 of 18 in this report. 25 left in all.');
    const second = q.items.filter((i) => i.documentId === 'd1')[1]!;
    expect(words(progressLine(q, second.id))).toBe('Value 5 of 18 in this report. 25 left in all.');
    // the contract's own example numbers (4 of 18, 37 left) with a bigger world
    const big = buildQueue([...many('d1', 15), ...many('d1', 3, { verification_status: 'confirmed' }), ...many('d2', 22)], REPORTS, { personId: ME, today: TODAY });
    expect(words(progressLine(big, firstWaiting(big, 'd1')!.id))).toBe('Value 4 of 18 in this report. 37 left in all.');
  });
  it("STORY-014 AC-1 '3 of 18 checked' per report row; '9 checked, 25 left' for the visit; 'Carry on checking' only when something has been checked", () => {
    const q = world();
    expect(words(reportProgressLine(q.reports[0]!))).toBe('3 of 18 checked');
    expect(words(reportProgressLine(q.reports[1]!))).toBe('6 of 16 checked');
    expect(words(progressSummary(q.counts))).toBe('9 checked, 25 left');
    expect(carryOn(q.counts)).toBe(true);
    expect(carryOn({ waiting: 4, checked: 0, reports: 1 })).toBe(false);
  });
  it("STORY-014 AC-1 VR-5 says '12 of 25 values checked.' from the counts", () => {
    expect(words(restCount({ waiting: 13, checked: 12, reports: 2 }))).toBe('12 of 25 values checked.');
  });
  it('STORY-014 AC-1 no sentence ever holds a percentage, a score or a marker name', () => {
    const q = world();
    const all = [words(sizeLine(q.counts)), words(progressLine(q, q.items[0]!.id)), words(reportProgressLine(q.reports[0]!)), words(progressSummary(q.counts)), words(restCount(q.counts))].join(' | ');
    expect(all).not.toMatch(/%|percent|score|confidence/i);
  });
});

describe('STORY-014 AC-3 skip and AC-1 resume', () => {
  it('STORY-014 AC-3 skip writes nothing and moves the value to the end of this visit: the counts do not change, the report stays, review-skipped has the id', () => {
    const q = buildQueue([...many('d1', 3), ...many('d2', 2)], [doc('d1'), doc('d2', { doc_date: '2026-05-03' })], { personId: ME, today: TODAY });
    const first = q.items[0]!;
    const s = skip(q, first.id);
    expect(s.items.map((i) => i.id)).toEqual([...q.items.slice(1), first].map((i) => i.id));
    expect(s.skipped).toEqual([first.id]);
    expect(s.counts).toEqual(q.counts); expect(s.reports).toEqual(q.reports);
    // skipping the same value again keeps it once in `skipped`
    expect(skip(s, s.items.at(-1)!.id).skipped).toEqual([first.id]);
    // the original is not changed (a queue is a value)
    expect(q.skipped).toEqual([]); expect(q.items[0]!.id).toBe(first.id);
  });
  it('STORY-014 AC-3 a skipped value is not stored: building the queue again from the same rows puts it first again, with nothing skipped', () => {
    const vs = many('d1', 3);
    const q = buildQueue(vs, [doc('d1')], { personId: ME, today: TODAY });
    const skipped = skip(q, q.items[0]!.id);
    expect(skipped.items[0]!.id).not.toBe(q.items[0]!.id);
    const again = buildQueue(vs, [doc('d1')], { personId: ME, today: TODAY });
    expect(again.items[0]!.id).toBe(q.items[0]!.id); expect(again.skipped).toEqual([]);
  });
  it('STORY-014 AC-3 skipping the last value in a report keeps it waiting at the end; answering a skipped value removes it from skipped', () => {
    const q = buildQueue(many('d1', 1), [doc('d1')], { personId: ME, today: TODAY });
    const s = skip(q, q.items[0]!.id);
    expect(s.items).toHaveLength(1); expect(s.skipped).toHaveLength(1);
    const a = answer(s, s.items[0]!.id);
    expect(a.skipped).toEqual([]); expect(a.items).toEqual([]);
  });
  it('STORY-014 AC-1 resume: after two answers the queue says 2 checked and the next value is the first still waiting (the place is the queue itself)', () => {
    const vs = many('d1', 5);
    let q = buildQueue(vs, [doc('d1')], { personId: ME, today: TODAY });
    q = answer(q, q.items[0]!.id); q = answer(q, q.items[0]!.id);
    expect(q.counts).toEqual({ waiting: 3, checked: 2, reports: 1 });
    expect(carryOn(q.counts)).toBe(true);
    expect(firstWaiting(q)!.id).toBe(vs[2]!.id);
    // the same state read back from the server (the two are confirmed now) is the same queue
    const fromServer = buildQueue(vs.map((v, i) => (i < 2 ? { ...v, verification_status: 'confirmed' as const } : v)), [doc('d1')], { personId: ME, today: TODAY });
    expect(fromServer.counts).toEqual(q.counts); expect(fromServer.items.map((i) => i.id)).toEqual(q.items.map((i) => i.id)); expect(fromServer.reports).toEqual(q.reports);
  });
  it('STORY-014 AC-1 an answered value counts as answered at once (a held answer moves the progress before the server has it)', () => {
    let q = buildQueue(many('d1', 18), [doc('d1')], { personId: ME, today: TODAY });
    const id = q.items[0]!.id;
    expect(words(progressLine(q, id))).toBe('Value 1 of 18 in this report. 18 left in all.');
    q = answer(q, id);
    expect(q.reports[0]).toMatchObject({ checked: 1, waiting: 17, total: 18 });
    expect(words(progressLine(q, q.items[0]!.id))).toBe('Value 2 of 18 in this report. 17 left in all.');
  });
  it('STORY-014 AC-1 afterAnswer: next value in the same report, VR-5 when the report is done and another waits, the done state when nothing waits', () => {
    const q0 = buildQueue([...many('d1', 2), ...many('d2', 1)], [doc('d1'), doc('d2', { doc_date: '2026-05-03' })], { personId: ME, today: TODAY });
    const q1 = answer(q0, q0.items[0]!.id);
    expect(afterAnswer(q1, 'd1')).toBe('next');
    const q2 = answer(q1, q1.items[0]!.id);
    expect(afterAnswer(q2, 'd1')).toBe('rest');
    expect(firstWaiting(q2)!.documentId).toBe('d2');
    const q3 = answer(q2, q2.items[0]!.id);
    expect(afterAnswer(q3, 'd2')).toBe('done');
    expect(q3.counts).toEqual({ waiting: 0, checked: 3, reports: 0 });
  });
  it('STORY-014 AC-1 firstWaiting of a report is the first value of that report (the report row opens VR-2 there), and null for a report with nothing waiting', () => {
    const q = buildQueue([...many('d1', 2), ...many('d2', 2)], [doc('d1'), doc('d2', { doc_date: '2026-05-03' })], { personId: ME, today: TODAY });
    expect(firstWaiting(q, 'd2')!.id).toBe(q.items.find((i) => i.documentId === 'd2')!.id);
    expect(firstWaiting(q, 'nope')).toBeNull();
    expect(firstWaiting(buildQueue([], [], { personId: ME, today: TODAY }))).toBeNull();
  });
  it('STORY-014 AC-1 an empty world is an empty queue with zero counts, not an error', () => {
    const q = buildQueue([], [], { personId: ME, today: TODAY });
    expect(q).toMatchObject({ reports: [], items: [], skipped: [], counts: { waiting: 0, checked: 0, reports: 0 } });
  });
});
