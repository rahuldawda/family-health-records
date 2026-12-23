// STORY-028 (developer tests): `refresh()`, the read behind what Home already shows (return to Home). The view never goes through loading or empty, and a late answer for another person is dropped.
import { describe, expect, it } from 'vitest';
import { createSummaryController } from '../src/insights/summary-state.ts';
import type { SummaryRead, SummaryReadResult } from '../src/insights/summary-api.ts';
import { config, high } from './helpers/summary-rows.ts';

const opts = { keyMarkers: config.keyMarkers, caps: config.caps };
const ok = (value: string, pending = 0): SummaryReadResult => ({ ok: true, rows: [high('K', value, '2026-01-01', 'mmol/L')], pending, reports: 1 });
function held() {
  const waits: Array<{ id: string; answer: (r: SummaryReadResult) => void; fail: () => void }> = [];
  const read: SummaryRead = (id) => new Promise((answer, reject) => { waits.push({ id, answer, fail: () => reject(new Error('boom')) }); });
  return { read, waits };
}
const settle = async (): Promise<void> => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
async function shown(first: SummaryReadResult = ok('6.1')) {
  const h = held();
  const c = createSummaryController(h.read, opts);
  c.show('p1'); h.waits[0]!.answer(first); await settle();
  const seen: string[] = [];
  c.subscribe(() => seen.push(c.state().view.kind));
  return { h, c, seen };
}

describe('STORY-028 refresh reads again behind what is shown', () => {
  it('STORY-028 the old view stays until the answer arrives, then the new values replace it; no loading in between', async () => {
    const { h, c, seen } = await shown();
    c.refresh();
    expect(h.waits.map((w) => w.id)).toEqual(['p1', 'p1']);
    expect(c.state().view.kind).toBe('content');
    expect(JSON.stringify(c.state())).toContain('6.1');
    h.waits[1]!.answer(ok('7.3')); await settle();
    expect(JSON.stringify(c.state())).toContain('7.3');
    expect(JSON.stringify(c.state())).not.toContain('6.1');
    expect(seen).toEqual(['content']);
  });
  it('STORY-028 with no person, or while the first read is still in flight, refresh reads nothing', () => {
    const h = held();
    const c = createSummaryController(h.read, opts);
    c.refresh();
    c.show('p1');
    c.refresh();
    expect(h.waits).toHaveLength(1);
  });
  it('STORY-028 a late answer of a refresh is dropped once another person is shown', async () => {
    const { h, c } = await shown();
    c.refresh();
    c.show('p2');
    h.waits[1]!.answer(ok('8888')); await settle();
    expect(c.state()).toEqual({ personId: 'p2', view: { kind: 'loading' } });
  });
  it('STORY-028 of two refreshes only the later answer counts', async () => {
    const { h, c } = await shown();
    c.refresh(); c.refresh();
    h.waits[2]!.answer(ok('7.3')); await settle();
    h.waits[1]!.answer(ok('5.5')); await settle();
    expect(JSON.stringify(c.state())).toContain('7.3');
  });
  it('STORY-028 a refresh that cannot read (offline, failed, or a throw) keeps what is drawn', async () => {
    const { h, c } = await shown();
    c.refresh(); h.waits[1]!.answer({ ok: false, code: 'offline' }); await settle();
    c.refresh(); h.waits[2]!.answer({ ok: false, code: 'failed' }); await settle();
    c.refresh(); h.waits[3]!.fail(); await settle();
    expect(c.state().view.kind).toBe('content');
    expect(JSON.stringify(c.state())).toContain('6.1');
  });
  it('STORY-028 a refresh that is forbidden removes the values: the person may no longer see them', async () => {
    const { h, c } = await shown();
    c.refresh(); h.waits[1]!.answer({ ok: false, code: 'forbidden' }); await settle();
    expect(c.state()).toEqual({ personId: 'p1', view: { kind: 'error' } });
  });
  it('STORY-028 refresh of a failed summary keeps the panel until it has an answer', async () => {
    const { h, c, seen } = await shown({ ok: false, code: 'failed' });
    c.refresh();
    expect(c.state().view.kind).toBe('error');
    h.waits[1]!.answer(ok('7.3')); await settle();
    expect(seen).toEqual(['content']);
  });
});
