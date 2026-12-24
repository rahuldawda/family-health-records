// STORY-010: the check screen asks again only when a deciding field has changed; an old answer never replaces a newer one.
import { describe, expect, it, vi } from 'vitest';
import { contentGate, type ContentCheck } from '../src/extraction/index.ts';

const of = (o: Record<string, unknown> = {}) => ({ personId: 'asha', docType: 'lab_report', docDate: '2026-06-14', lab: 'City Lab', ...o });
const tick = () => new Promise((r) => setTimeout(r, 0));
const found: ContentCheck = { ok: true, match: { lab: 'City Lab', date: '2026-06-14' } };
const none: ContentCheck = { ok: true, match: null };

describe('STORY-010 the content check of the check screen', () => {
  it('STORY-010 asks once per change of person, date or lab, not for case or spacing', async () => {
    const run = vi.fn(async () => found);
    const g = contentGate(run, () => {});
    expect(g.ask(of())).toBe(true);
    await tick();
    expect(g.answer()).toEqual(found);
    expect(g.ask(of({ lab: ' city  lab ' }))).toBe(false);
    expect(run).toHaveBeenCalledTimes(1);
    g.ask(of({ personId: 'ravi' })); g.ask(of({ docDate: '2026-06-15' })); g.ask(of({ lab: 'Other' }));
    expect(run).toHaveBeenCalledTimes(4);
  });
  it.each([['no date', { docDate: null }], ['no lab', { lab: '  ' }], ['a type whose values are not read', { docType: 'bill' }]])('STORY-010 %s: nothing is asked and the old answer goes', async (_n, o) => {
    const run = vi.fn(async () => found);
    const g = contentGate(run, () => {}, { of: of(), check: found });
    expect(g.ask(of(o))).toBe(false);
    expect(g.answer()).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });
  it('STORY-010 the answer made before the screen opened is used without asking again', () => {
    const run = vi.fn(async () => none);
    const g = contentGate(run, () => {}, { of: of(), check: found });
    expect(g.ask(of())).toBe(false);
    expect(g.answer()).toEqual(found);
    expect(run).not.toHaveBeenCalled();
  });
  it('STORY-010 a late answer for earlier fields is dropped', async () => {
    let first!: (c: ContentCheck) => void;
    const run = vi.fn().mockImplementationOnce(() => new Promise<ContentCheck>((r) => { first = r; })).mockResolvedValue(none);
    const g = contentGate(run, () => {});
    g.ask(of()); g.ask(of({ lab: 'Other' }));
    await tick();
    first(found); await tick();
    expect(g.answer()).toEqual(none);
    expect(g.running()).toBe(false);
  });
  it('STORY-010 only a failed check is retried; a rejected one counts as failed', async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(none);
    const g = contentGate(run, () => {});
    g.ask(of()); await tick();
    expect(g.answer()).toEqual({ ok: false });
    g.retry(); await tick();
    expect(g.answer()).toEqual(none);
    g.retry();
    expect(run).toHaveBeenCalledTimes(2);
  });
});
