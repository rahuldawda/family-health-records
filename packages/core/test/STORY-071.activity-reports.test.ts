// STORY-071 AC-1 (report part) and AC-3, AC-5 (S5-B9, core): what an Activity row about a report is, as data. Plan: docs/testing/s5/S5-B9.md (RC-7, RC-8, RC-16). Contract: docs/design/contracts/S5-B9.md section 3 and questions 13, 14.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/activity-reports.ts
//   reportRow(entry: { action: string; documentId: string | null; at: string; actor: { kind: 'member'; name: string } | { kind: 'former' } | { kind: 'system' } },
//             ctx: { docs: Record<string, { type: string; inTrash: boolean } | undefined> /* what the reader can read now */; personName: string | null /* null when the reader cannot see the person */ })
//     -> { sentence: 'upload' | 'view' | 'edit' | 'confirm' | 'delete' | 'restore' | 'purge' | 'other'; typeKey: string | null /* null: read "a report" */; person: { kind: 'named'; name: string } | { kind: 'hidden' }; link: 'report' | 'deleted' | 'none' }
// The words ("Ravi added a lab report for Asha") come from the catalogue in the app tests (apps/*/test/STORY-071.activity-reports.test.tsx).
import { describe, expect, it } from 'vitest';
import { reportRow } from '../src/insights/activity-reports.ts';

const actor = { kind: 'member' as const, name: 'Ravi' };
const entry = (action: string, documentId: string | null = 'd1') => ({ action, documentId, at: '2026-12-12T09:00:00Z', actor });
const live = { d1: { type: 'lab_report', inTrash: false } };
const gone = { d1: { type: 'lab_report', inTrash: true } };

describe('STORY-071 AC-1 the report sentences are chosen by action', () => {
  for (const a of ['upload', 'view', 'edit', 'confirm', 'delete', 'restore', 'purge'] as const) {
    it(`STORY-071 AC-1 action ${a} gives the ${a} sentence with the type and the person`, () => {
      const r = reportRow(entry(a), { docs: live, personName: 'Asha' });
      expect(r.sentence).toBe(a);
      expect(r.person).toEqual({ kind: 'named', name: 'Asha' });
    });
  }
  it('STORY-071 AC-1 an action the build does not know is "other" (the sentence "<actor> made a change"), never the raw word', () => {
    expect(reportRow(entry('some_future_action'), { docs: live, personName: 'Asha' }).sentence).toBe('other');
  });
  it('STORY-071 AC-1 the type of a report that exists is its type key; one in Trash or purged is "a report" (typeKey null)', () => {
    expect(reportRow(entry('upload'), { docs: live, personName: 'Asha' }).typeKey).toBe('lab_report');
    expect(reportRow(entry('delete'), { docs: gone, personName: 'Asha' }).typeKey).toBeNull();
    expect(reportRow(entry('purge'), { docs: {}, personName: 'Asha' }).typeKey).toBeNull();
  });
  it('STORY-071 AC-1 every one of the nine types gives its own key (no type folded into "other")', () => {
    for (const t of ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other']) {
      expect(reportRow(entry('upload'), { docs: { d1: { type: t, inTrash: false } }, personName: 'Asha' }).typeKey).toBe(t);
    }
  });
});

describe('STORY-071 AC-3 a report that still exists opens; a trashed or purged one is "deleted" and not a link', () => {
  it('STORY-071 AC-3 a report still present: a link to it', () => {
    expect(reportRow(entry('upload'), { docs: live, personName: 'Asha' }).link).toBe('report');
  });
  it('STORY-071 AC-3 a report in Trash: deleted, not a link', () => {
    expect(reportRow(entry('upload'), { docs: gone, personName: 'Asha' }).link).toBe('deleted');
  });
  it('STORY-071 AC-3 a purged report (the reader can no longer read it): deleted, not a link', () => {
    expect(reportRow(entry('upload'), { docs: {}, personName: 'Asha' }).link).toBe('deleted');
  });
  it('STORY-071 AC-3 a purge row is always deleted, even if a row with that id came back', () => {
    expect(reportRow({ ...entry('purge'), actor: { kind: 'system' } }, { docs: live, personName: 'Asha' }).link).toBe('deleted');
  });
  it('STORY-071 AC-3 restored: the older rows of the same report are links again (the row follows the report now, not the action)', () => {
    expect(reportRow(entry('delete'), { docs: live, personName: 'Asha' }).link).toBe('report');
  });
  it('STORY-071 AC-3 an entry with no document id (a membership entry) is not a report row: link none', () => {
    expect(reportRow(entry('join', null), { docs: live, personName: 'Asha' }).link).toBe('none');
  });
});

describe('STORY-071 AC-5 a report row about a person the reader cannot see (question 14)', () => {
  it('STORY-071 AC-5 the person is hidden, the row is neither a link nor "deleted", and no name is in the result', () => {
    const r = reportRow(entry('upload'), { docs: {}, personName: null });
    expect(r.person).toEqual({ kind: 'hidden' });
    expect(r.link).toBe('none');
    expect(JSON.stringify(r)).not.toContain('Asha');
  });
  it('STORY-071 AC-5 a hidden person also hides the type: the document is not readable, so "a report"', () => {
    expect(reportRow(entry('upload'), { docs: {}, personName: null }).typeKey).toBeNull();
  });
});

describe('STORY-071 AC-4 actors on report rows', () => {
  it('STORY-071 AC-4 a former member and the system are carried through unchanged', () => {
    expect(reportRow({ ...entry('upload'), actor: { kind: 'former' } }, { docs: live, personName: 'Asha' })).toBeDefined();
    expect(reportRow({ ...entry('purge'), actor: { kind: 'system' } }, { docs: {}, personName: 'Asha' }).sentence).toBe('purge');
  });
});
