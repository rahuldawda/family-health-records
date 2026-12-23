// STORY-028 AC-7 and the states of the summary (S5-B8, core): what the Home summary controller shows for the chosen person, and never for another. Plan: docs/testing/s5/S5-B8.md (SC-12, SC-13).
// Module under test (the builder's API): packages/core/src/insights/summary-state.ts  createSummaryController(read, options) -> { state(), subscribe(l), show(personId | null), retry() }
//   view kinds: loading | error | offline | empty | empty_read | waiting { count } | content { summary }
// No timer: every wait is on a promise the test holds.
import { describe, expect, it } from 'vitest';
import { createSummaryController } from '../src/insights/summary-state.ts';
import type { SummaryRead, SummaryReadResult } from '../src/insights/summary-api.ts';
import { summaryConfig } from '../src/insights/summary.ts';
import { config, high, val } from './helpers/summary-rows.ts';

const opts = { keyMarkers: config.keyMarkers, caps: config.caps };
const ok = (o: Partial<Extract<SummaryReadResult, { ok: true }>> = {}): SummaryReadResult => ({ ok: true, rows: [], pending: 0, reports: 0, ...o });
/** A read the test resolves by hand, per person. */
function held() {
  const waits = new Map<string, Array<(r: SummaryReadResult) => void>>();
  const calls: string[] = [];
  const read: SummaryRead = (id) => new Promise((resolve) => { calls.push(id); waits.set(id, [...(waits.get(id) ?? []), resolve]); });
  return { read, calls, answer: (id: string, r: SummaryReadResult) => { const w = waits.get(id)?.shift(); if (!w) throw new Error(`no read waiting for ${id}`); w(r); } };
}
const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await Promise.resolve(); };

describe('STORY-028 the summary shows one person, the one chosen', () => {
  it('STORY-028 before a person is known nothing is shown for anyone and nothing is read', () => {
    const h = held();
    const c = createSummaryController(h.read, opts);
    expect(c.state()).toEqual({ personId: null, view: { kind: 'loading' } });
    expect(h.calls).toEqual([]);
  });
  it('STORY-028 show(person) is loading at once; the answer gives content for that person only', async () => {
    const h = held();
    const c = createSummaryController(h.read, opts);
    c.show('p1');
    expect(c.state()).toEqual({ personId: 'p1', view: { kind: 'loading' } });
    h.answer('p1', ok({ rows: [high('K', '6.1', '2026-01-01', 'mmol/L')] }));
    await settle();
    const s = c.state();
    expect(s.personId).toBe('p1');
    expect(s.view.kind).toBe('content');
    if (s.view.kind === 'content') expect(s.view.summary.outAll.map((x) => x.code)).toEqual(['K']);
  });
  it('STORY-028 a pick of another person shows loading at once and no card of the previous person remains; the late answer of the first person is dropped', async () => {
    const h = held();
    const c = createSummaryController(h.read, opts);
    c.show('p1');
    h.answer('p1', ok({ rows: [high('K', '7777', '2026-01-01', 'mmol/L')] }));
    await settle();
    expect(c.state().view.kind).toBe('content');
    c.show('p2');
    expect(c.state()).toEqual({ personId: 'p2', view: { kind: 'loading' } });
    expect(JSON.stringify(c.state())).not.toContain('7777');
    c.show('p3');
    h.answer('p2', ok({ rows: [high('K', '8888', '2026-01-01', 'mmol/L')] })); // p2 is no longer shown: dropped
    await settle();
    expect(c.state()).toEqual({ personId: 'p3', view: { kind: 'loading' } });
    expect(JSON.stringify(c.state())).not.toContain('8888');
    h.answer('p3', ok({ rows: [val('LDL_C', '90', '2026-01-01', { flag: null, ref_high: 100 })] }));
    await settle();
    expect(c.state().personId).toBe('p3');
    expect(JSON.stringify(c.state())).not.toContain('7777');
    expect(JSON.stringify(c.state())).not.toContain('8888');
  });
  it('STORY-028 choosing the same person again reads nothing again; show(null) clears to loading with no person', async () => {
    const h = held();
    const c = createSummaryController(h.read, opts);
    c.show('p1'); h.answer('p1', ok({ reports: 1 })); await settle();
    c.show('p1');
    expect(h.calls).toEqual(['p1']);
    c.show(null);
    expect(c.state()).toEqual({ personId: null, view: { kind: 'loading' } });
  });
  it('STORY-028 listeners hear every change, and stop hearing after unsubscribe', async () => {
    const h = held();
    const c = createSummaryController(h.read, opts);
    let n = 0;
    const off = c.subscribe(() => { n++; });
    c.show('p1'); const afterShow = n;
    expect(afterShow).toBeGreaterThan(0);
    h.answer('p1', ok()); await settle();
    expect(n).toBeGreaterThan(afterShow);
    off(); const seen = n;
    c.retry(); expect(n).toBe(seen);
  });
});

describe('STORY-028 the states (NAVIGATION 11.4)', () => {
  const view = async (r: SummaryReadResult) => { const h = held(); const c = createSummaryController(h.read, opts); c.show('p'); h.answer('p', r); await settle(); return c.state().view; };
  it('STORY-028 no reports and nothing waiting: empty', async () => { expect((await view(ok())).kind).toBe('empty'); });
  it('STORY-028 reports but nothing read and nothing waiting: empty_read (never empty)', async () => { expect((await view(ok({ reports: 2 }))).kind).toBe('empty_read'); });
  it('STORY-028 AC-7 only waiting values: waiting with their count, even with no report counted, and never empty or empty_read', async () => {
    expect(await view(ok({ pending: 3, reports: 1 }))).toEqual({ kind: 'waiting', count: 3 });
    expect((await view(ok({ pending: 1 }))).kind).toBe('waiting');
    expect((await view(ok({ rows: [val('LDL_C', '5', '2026-01-01', { verification_status: 'pending' })] }))).kind).toBe('waiting');
  });
  it('STORY-028 AC-7 some checked and some waiting: content, with the waiting count in the summary', async () => {
    const v = await view(ok({ rows: [high('K', '6', '2026-01-01', 'mmol/L')], pending: 2, reports: 1 }));
    expect(v.kind).toBe('content');
    if (v.kind === 'content') expect(v.summary.waiting).toBe(2);
  });
  it('STORY-028 a read that fails is error, an offline read is offline, a throw is error; Retry reads again for the same person and shows loading first', async () => {
    expect((await view({ ok: false, code: 'failed' })).kind).toBe('error');
    expect((await view({ ok: false, code: 'forbidden' })).kind).toBe('error');
    expect((await view({ ok: false, code: 'offline' })).kind).toBe('offline');
    const c = createSummaryController(() => Promise.reject(new Error('boom')), opts);
    c.show('p'); await settle();
    expect(c.state().view.kind).toBe('error');
    const h = held();
    const c2 = createSummaryController(h.read, opts);
    c2.show('p'); h.answer('p', { ok: false, code: 'failed' }); await settle();
    c2.retry();
    expect(c2.state()).toEqual({ personId: 'p', view: { kind: 'loading' } });
    h.answer('p', ok({ rows: [high('K', '6', '2026-01-01', 'mmol/L')] })); await settle();
    expect(c2.state().view.kind).toBe('content');
    expect(h.calls).toEqual(['p', 'p']);
  });
  it('STORY-028 the error carries no text from the server or the person (the view holds a kind only)', async () => {
    expect(await view({ ok: false, code: 'failed' })).toEqual({ kind: 'error' });
  });
  it('STORY-028 the controller reads the config by default (the same caps and key list the build gets)', async () => {
    const h = held();
    const c = createSummaryController(h.read);
    c.show('p');
    const rows = config.keyMarkers.slice(0, 8).map((k, i) => val(k, '12', `2026-01-0${i + 1}`, { flag: null, ref_low: 1, ref_high: 99, unit: 'mg/dL' }));
    h.answer('p', ok({ rows })); await settle();
    const v = c.state().view;
    if (v.kind !== 'content') throw new Error(`expected content, got ${v.kind}`);
    expect(v.summary.latest.length).toBeLessThanOrEqual(summaryConfig.caps.latest);
  });
});
