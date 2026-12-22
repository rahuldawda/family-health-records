import { describe, expect, it } from 'vitest';
import { buildSummary, cardLabel, changeSentence, createSummaryController, outOfRangeCodes, rangeLine, summaryConfig, unitInWords, type ChartRow } from '../src/index.ts';

let n = 0;
const row = (o: Partial<ChartRow> & { marker_code: string; taken_on: string }): ChartRow => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, profile_id: 'p1', document_id: 'd1', page_no: 1, value_normalised: null, unit_normalised: 'mg/dL',
  value_original: null, unit_original: 'mg/dL', ref_low: null, ref_high: null, ref_range_text: null, flag: null, verification_status: 'confirmed', source_deleted: false, ...o,
});
const v = (code: string, date: string, value: number, extra: Partial<ChartRow> = {}): ChartRow => row({ marker_code: code, taken_on: date, value_normalised: value, value_original: String(value), ...extra });
const o = (keyMarkers: string[] = [...summaryConfig.keyMarkers]) => ({ keyMarkers, caps: summaryConfig.caps });

describe('STORY-028 AC-1 AC-4 summary build (developer tests)', () => {
  it('STORY-028 AC-1: config holds 15 ordered codes, all numeric core dictionary entries', () => {
    expect(summaryConfig.keyMarkers).toHaveLength(15);
    for (const c of summaryConfig.keyMarkers) expect(outOfRangeCodes.has(c)).toBe(true);
  });
  it('STORY-028 AC-2: latest 130 and previous 145 gives Down 15 mg/dL since the previous date', () => {
    const s = buildSummary([v('LDL_C', '2026-01-01', 145, { ref_high: 100 }), v('LDL_C', '2026-06-14', 130, { ref_high: 100 })], o());
    const c = s.outAll[0]!;
    expect(c.change).toEqual({ kind: 'down', amount: '15', unit: 'mg/dL', since: '2026-01-01' });
    expect(changeSentence(c)).toBe('Down 15 mg/dL since 1 Jan 2026');
  });
  it('STORY-028 AC-3: one value gives First result', () => {
    const c = buildSummary([v('HBA1C', '2026-01-01', 5.4, { unit_normalised: '%', unit_original: '%' })], o()).latestAll[0]!;
    expect(c.change).toEqual({ kind: 'first' });
    expect(changeSentence(c)).toBe('First result');
  });
  it('STORY-028 AC-4: out of range uses every numeric core marker; latest only the key list; a test is in one section', () => {
    const s = buildSummary([v('K', '2026-03-01', 6.1, { ref_low: 3.5, ref_high: 5.1, unit_normalised: 'mmol/L', unit_original: 'mmol/L' }), v('LDL_C', '2026-03-02', 90, { ref_high: 100 }), v('RBC', '2026-03-02', 4.5, { ref_low: 4, ref_high: 6, unit_normalised: '10^12/L', unit_original: '10^12/L' })], o());
    expect(s.outAll.map((c) => c.code)).toEqual(['K']);
    expect(s.latestAll.map((c) => c.code)).toEqual(['LDL_C']);
    expect(s.hasKeyValues).toBe(true);
  });
  it('STORY-028 AC-4: only the latest value decides the section', () => {
    const s = buildSummary([v('LDL_C', '2026-01-01', 190, { ref_high: 100 }), v('LDL_C', '2026-05-01', 90, { ref_high: 100 })], o());
    expect(s.outAll).toHaveLength(0);
    expect(s.latestAll[0]!.value).toBe(90);
  });
  it('STORY-028 AC-1: latest follows the config order; a configured unknown code is ignored; a two-entry config limits the cards', () => {
    const rows = [v('TG', '2026-01-01', 120, { ref_high: 150 }), v('HDL_C', '2026-01-02', 50, { ref_low: 40 }), v('LDL_C', '2026-01-03', 90, { ref_high: 100 })];
    expect(buildSummary(rows, o()).latestAll.map((c) => c.code)).toEqual(['LDL_C', 'HDL_C', 'TG']);
    expect(buildSummary(rows, o(['TG', 'NOT_A_CODE', 'LDL_C'])).latestAll.map((c) => c.code)).toEqual(['TG', 'LDL_C']);
  });
  it('STORY-028 AC-7: pending and rejected never show; pending is counted; auto_accepted is unverified', () => {
    const s = buildSummary([v('LDL_C', '2026-01-01', 90, { ref_high: 100, verification_status: 'auto_accepted' }), v('LDL_C', '2026-02-01', 300, { verification_status: 'pending' }), v('LDL_C', '2026-03-01', 400, { verification_status: 'rejected' })], o());
    expect(s.waiting).toBe(1);
    expect(s.latestAll[0]).toMatchObject({ value: 90, unverified: true, change: { kind: 'first' } });
  });
  it('STORY-028 AC-7: a value whose report is in the trash carries the source deleted mark', () => {
    expect(buildSummary([v('LDL_C', '2026-01-01', 90, { source_deleted: true })], o()).latestAll[0]!.sourceDeleted).toBe(true);
  });
  it('STORY-028 AC-2: a 0.3 step has no float artefact', () => {
    const rows = [v('GLU_FASTING', '2026-01-01', 6.9, { value_original: '6.9', ref_high: 100 }), v('GLU_FASTING', '2026-02-01', 7.2, { value_original: '7.2', ref_high: 100 })];
    const c = buildSummary(rows, o()).latestAll[0]!;
    expect(c.change).toEqual({ kind: 'up', amount: '0.3', unit: 'mg/dL', since: '2026-01-01' });
  });
  it('STORY-028 AC-1: caps and hidden counts', () => {
    const rows = ['HBA1C', 'GLU_FASTING', 'GLU_PP', 'CHOL_TOTAL', 'LDL_C', 'HDL_C', 'TG', 'CREAT'].map((c, i) => v(c, `2026-01-0${i + 1}`, 10, { ref_high: 100 }));
    const s = buildSummary(rows, o());
    expect(s.latest).toHaveLength(6);
    expect(s.latestHidden).toBe(2);
  });
  it('STORY-028 AC-1: range line and card label words', () => {
    const c = buildSummary([v('LDL_C', '2026-06-14', 142, { ref_low: 50, ref_high: 99, flag: 'H' })], o()).outAll[0]!;
    expect(rangeLine(c)).toBe('Report range 50 to 99 mg/dL');
    expect(cardLabel(c)).toBe('LDL cholesterol 142 milligrams per decilitre, High, report range 50 to 99 milligrams per decilitre, 14 Jun 2026, First result');
    expect(unitInWords('mmol/L')).toBe('millimoles per litre');
    expect(rangeLine({ low: null, high: 200, unit: 'mg/dL', printedRange: null })).toBe('Report range under 200 mg/dL');
    expect(rangeLine({ low: 40, high: null, unit: 'mg/dL', printedRange: null })).toBe('Report range above 40 mg/dL');
    expect(rangeLine({ low: null, high: null, unit: 'mg/dL', printedRange: null })).toBeNull();
  });
  it('STORY-028 AC-1: no interpretation word in any summary string', async () => {
    const cat = JSON.stringify((await import('../../i18n/locales/en/summary.json', { with: { type: 'json' } })).default);
    for (const w of ['better', 'worse', 'improv', 'normal for you', 'good', 'bad']) expect(cat.toLowerCase()).not.toContain(w);
  });
});

describe('STORY-028 AC-4 summary controller (developer tests)', () => {
  it('STORY-028 AC-4: loading for a new person at once, stale answers are dropped, retry reads again', async () => {
    const gates = new Map<string, (r: Awaited<ReturnType<Parameters<typeof createSummaryController>[0]>>) => void>();
    const c = createSummaryController((id) => new Promise((res) => { gates.set(id, res); }), summaryConfig);
    c.show('a'); c.show('b');
    expect(c.state()).toEqual({ personId: 'b', view: { kind: 'loading' } });
    gates.get('a')!({ ok: true, rows: [v('LDL_C', '2026-01-01', 90)], pending: 0, reports: 1 });
    await Promise.resolve();
    expect(c.state().view.kind).toBe('loading');
    gates.get('b')!({ ok: true, rows: [], pending: 2, reports: 1 });
    await new Promise((r) => setTimeout(r, 0));
    expect(c.state().view).toEqual({ kind: 'waiting', count: 2 });
    c.retry();
    gates.get('b')!({ ok: false, code: 'offline' });
    await new Promise((r) => setTimeout(r, 0));
    expect(c.state().view.kind).toBe('offline');
  });
  it('STORY-028 AC-4: the empty states', async () => {
    const mk = (pending: number, reports: number) => { const c = createSummaryController(async () => ({ ok: true, rows: [], pending, reports }), summaryConfig); c.show('a'); return c; };
    const a = mk(0, 0); const b = mk(0, 3);
    await new Promise((r) => setTimeout(r, 0));
    expect(a.state().view.kind).toBe('empty');
    expect(b.state().view.kind).toBe('empty_read');
  });
});
