// STORY-071 AC-1 (report part), AC-3, AC-5 (UI, web, S5-B9): the Activity screen's rows about reports. New file; STORY-071.activity-screen is protected and stays green.
// Plan: docs/testing/s5/S5-B9.md (RC-7, RC-8, RC-16). Contract: docs/design/contracts/S5-B9.md section 3 and questions 13, 14. Server render.
// Contract proposed by the qa-lead (tell the qa-lead before renaming): ActivityScreen entries may carry `document?: { id: string; type: string | null; state: 'present' | 'deleted' }`, a screen prop `onOpenReport?(documentId): void`,
// and `subject: { hidden: true }` when the reader cannot see the person. type is a document type key (the nine) or null ("a report"). Ids: activity-entry-<id>, activity-link-<id>, activity-deleted-<id>.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ActivityScreen } from '../src/ActivityScreen.tsx';
import { all, byId, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
type Entry = React.ComponentProps<typeof ActivityScreen>['entries'][number];
const ravi = { kind: 'member' as const, name: 'Ravi' };
const row = (action: string, o: Record<string, unknown> = {}): Entry => ({ id: 'x', at: '2026-12-12T09:00:00Z', action, actor: ravi, subject: { name: 'Asha' }, document: { id: 'd1', type: 'lab_report', state: 'present' }, ...o }) as Entry;
const screen = (entries: Entry[]) => render(<ActivityScreen entries={entries} onLoadMore={noop} onRetry={noop} onOpenReport={noop} />);
const sentence = (e: Entry) => text(byId(screen([e]), 'activity-entry-x')).replace(/\s+/g, ' ');

describe('STORY-071 AC-1 the report sentences, with the type and its article, and the date', () => {
  it('STORY-071 AC-1 upload: "Ravi added a lab report for Asha", then the date', () => { expect(sentence(row('upload'))).toMatch(/^Ravi added a lab report for Asha\b.*12 Dec 2026/); });
  it('STORY-071 AC-1 view: "Ravi opened a lab report of Asha"', () => { expect(sentence(row('view'))).toMatch(/^Ravi opened a lab report of Asha\b/); });
  it('STORY-071 AC-1 edit: "Ravi changed details of a lab report of Asha"', () => { expect(sentence(row('edit'))).toMatch(/^Ravi changed details of a lab report of Asha\b/); });
  it('STORY-071 AC-1 confirm: "Ravi checked values in a lab report of Asha"', () => { expect(sentence(row('confirm'))).toMatch(/^Ravi checked values in a lab report of Asha\b/); });
  it('STORY-071 AC-1 restore: "Ravi restored a lab report of Asha"', () => { expect(sentence(row('restore'))).toMatch(/^Ravi restored a lab report of Asha\b/); });
  it('STORY-071 AC-1 delete: "Ravi moved a report of Asha to Trash" (a report in Trash reads "a report", its type is not read)', () => {
    expect(sentence(row('delete', { document: { id: 'd1', type: null, state: 'deleted' } }))).toMatch(/^Ravi moved a report of Asha to Trash\b/);
  });
  it('STORY-071 AC-1 purge: "System deleted a report of Asha permanently"', () => {
    expect(sentence(row('purge', { actor: { kind: 'system' }, document: { id: 'd1', type: null, state: 'deleted' } }))).toMatch(/^System deleted a report of Asha permanently\b/);
  });
  it('STORY-071 AC-1 each type has its article: an insurance policy, an imaging report, a bill, a vaccination record, a prescription', () => {
    const say = (t: string) => sentence(row('upload', { document: { id: 'd1', type: t, state: 'present' } }));
    expect(say('insurance_policy')).toMatch(/added an insurance policy for Asha/);
    expect(say('imaging_report')).toMatch(/added an imaging report for Asha/);
    expect(say('bill')).toMatch(/added a bill for Asha/);
    expect(say('prescription')).toMatch(/added a prescription for Asha/);
    expect(say('discharge_summary')).toMatch(/added a discharge summary for Asha/);
    for (const t of ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other']) expect(say(t), t).not.toMatch(/made a change|undefined|\bnull\b|_/);
  });
  it('STORY-071 AC-1 an action the build does not know still reads "<actor> made a change", with no raw word', () => { expect(sentence(row('some_future_action'))).toMatch(/^Ravi made a change\b/); expect(sentence(row('some_future_action'))).not.toContain('some_future_action'); });
  it('STORY-071 AC-1 no health text: a lab, doctor, value or file name given on the document is never printed', () => {
    const html = screen([row('upload', { document: { id: 'd1', type: 'lab_report', state: 'present', lab: 'CANARY-LAB', doctor: 'CANARY-DOC', value: '999' } })]);
    expect(pageText(html)).not.toMatch(/CANARY|999/);
  });
});

describe('STORY-071 AC-3 a present report is a link; a trashed or purged one reads "Deleted" and is not a link', () => {
  it('STORY-071 AC-3 a report still present: `activity-link-x` is one link (or button), the row\'s one focus stop, no Deleted chip', () => {
    const html = screen([row('upload')]);
    const links = all(html, (e) => (e.attrs['data-testid'] ?? '') === 'activity-link-x');
    expect(links).toHaveLength(1);
    expect(['a', 'button']).toContain(links[0]!.tag);
    expect(all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('activity-deleted-'))).toHaveLength(0);
    expect(all(html, (e) => ['a', 'button'].includes(e.tag) && (e.attrs['data-testid'] ?? '').startsWith('activity-entry-')).length + links.length, 'one focus stop per row').toBe(1);
  });
  it('STORY-071 AC-3 a report in Trash or purged: `activity-deleted-x` says "Deleted", and the row holds no link and no button', () => {
    for (const e of [row('upload', { document: { id: 'd1', type: null, state: 'deleted' } }), row('purge', { actor: { kind: 'system' }, document: { id: 'd1', type: null, state: 'deleted' } })]) {
      const html = screen([e]);
      expect(text(byId(html, 'activity-deleted-x'))).toContain('Deleted');
      expect(all(html, (el) => el.tag === 'a' || el.tag === 'button')).toHaveLength(0);
    }
  });
  it('STORY-071 AC-3 the "Deleted" chip is words plus an icon that is hidden from screen readers', () => {
    const chip = byId(screen([row('upload', { document: { id: 'd1', type: null, state: 'deleted' } })]), 'activity-deleted-x');
    expect(all(chip!, (e) => e.attrs['aria-hidden'] === 'true').length).toBeGreaterThan(0);
  });
  it('STORY-071 AC-3 membership rows are unchanged: not links, no chip, the slice 3 words', () => {
    const html = screen([{ id: 'm', at: '2026-12-02T10:00:00Z', action: 'join', actor: ravi } as Entry]);
    expect(text(byId(html, 'activity-entry-m'))).toMatch(/^Ravi joined\b/);
    expect(all(html, (e) => ['a', 'button'].includes(e.tag))).toHaveLength(0);
  });
});

describe('STORY-071 AC-5 a report row about a person the reader cannot see (question 14)', () => {
  const html = screen([row('upload', { subject: { hidden: true }, document: { id: 'd1', type: null, state: 'deleted' } })]);
  it('STORY-071 AC-5 the sentence says "someone" in the person\'s place, with no name and no "null"', () => {
    const t = text(byId(html, 'activity-entry-x'));
    expect(t).toMatch(/^Ravi added a report for someone\b/);
    expect(t).not.toMatch(/Asha|null|undefined/);
  });
  it('STORY-071 AC-5 and it is neither a link nor "Deleted"', () => {
    expect(all(html, (e) => e.tag === 'a' || e.tag === 'button')).toHaveLength(0);
    expect(all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('activity-deleted-'))).toHaveLength(0);
  });
});
