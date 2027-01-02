// STORY-127: the store of the page that checks a whole report (ticks, forms, one save, every outcome), the button of a group, and the maths of the strips. Made-up values.
import { describe, expect, it } from 'vitest';
import { createCheckAll, fitStrip, groupButton, inGroups, lineAbove, lineAt, stripOf, type Pixels, type ReviewValue, type RowAnswer, type RowResult } from '../src/review/index.ts';

const val = (id: string, o: Partial<ReviewValue> = {}): ReviewValue => ({
  id, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, Number(id.slice(1)) / 100, 0.8, 0.02], rawText: 'HAEMOGLOBIN 13.8 g/dL 13 - 17', markerCode: 'HGB', printedName: 'HAEMOGLOBIN', printedHeading: null, waitReason: 'not_digital', version: 1,
  valueOriginal: '13.8', unitOriginal: 'g/dL', valueNormalised: 13.8, unitNormalised: 'g/dL', refRangeText: '13 - 17', refLow: 13, refHigh: 17, flag: null, origin: 'parser', status: 'pending', ...o,
});
type Loaded = { ok: true; values: ReviewValue[] } | { ok: false; code: string };
async function make(values: ReviewValue[], answer: (a: RowAnswer) => RowResult = (a) => ({ id: a.id, ok: true, version: 2 })) {
  let loaded: Loaded = { ok: true, values };
  const sent: RowAnswer[][] = []; const accepted: string[] = []; const codes: string[] = [];
  const store = createCheckAll({
    api: { ofReport: async () => loaded as never, answerMany: async (_t, _d, a) => { sent.push(a as RowAnswer[]); return (a as RowAnswer[]).map(answer); } },
    token: async () => 't', onAccepted: (_p, a) => accepted.push(a), onCode: (c) => codes.push(c),
  });
  await store.open('d1');
  return { store, sent, accepted, codes, next: (l: Loaded) => { loaded = l; } };
}

describe('STORY-127 the page that checks a report: ticks and one save', () => {
  it('STORY-127 nothing is ticked at the start, and a tick is not a save', async () => {
    const { store, sent } = await make([val('v1'), val('v2')]);
    expect(store.state().ticked.size).toBe(0); expect(store.state().left).toBe(2);
    store.tick(['v1'], true);
    expect(store.state().left).toBe(1); expect(sent).toHaveLength(0);
    store.tick(['v1'], false);
    expect(store.state().ticked.size).toBe(0);
  });
  it('STORY-127 a row without a number cannot be ticked before its form is filled in', async () => {
    const { store } = await make([val('v1', { valueOriginal: null })]);
    store.tick(['v1'], true);
    expect(store.state().ticked.size).toBe(0);
    store.fill('v1', { kind: 'listed', fields: { markerCode: 'HGB', value: '13.8', sign: '', unit: 'g/dL' } });
    expect([...store.state().ticked]).toEqual(['v1']);
  });
  it('STORY-127 one save for all ticked rows: they leave the list, the rest stays, and the line says how many', async () => {
    const { store, sent, accepted } = await make([val('v1'), val('v2'), val('v3')]);
    store.tick(['v1', 'v3'], true);
    expect(await store.save()).toBe(true);
    expect(sent).toEqual([[{ id: 'v1', version: 1, kind: 'same' }, { id: 'v3', version: 1, kind: 'same' }]]);
    const s = store.state();
    expect(s.note).toEqual({ k: 'saved', saved: 2, left: 1 }); expect(s.saving).toBe(0); expect(s.ticked.size).toBe(0);
    expect([...s.rows.closely, ...s.rows.newTests, ...s.rows.clear].map((r) => r.value.id)).toEqual(['v2']);
    expect(s.values.filter((v) => v.status === 'confirmed')).toHaveLength(2);
    expect(accepted).toEqual(['confirmed', 'confirmed']);
  });
  it('STORY-127 the last save says that every value is checked', async () => {
    const { store } = await make([val('v1')]);
    store.tick(['v1'], true); await store.save();
    expect(store.state().note).toEqual({ k: 'done' });
  });
  it('STORY-127 "not a test result" is saved with the rest, and can be undone until then', async () => {
    const { store, sent, accepted } = await make([val('v1'), val('v2')]);
    store.fill('v1', { kind: 'notResult' });
    expect(store.state().ticked.has('v1')).toBe(true);
    store.unmark('v1');
    expect(store.state().ticked.has('v1')).toBe(false); expect(store.state().forms.size).toBe(0);
    store.fill('v1', { kind: 'notResult' }); await store.save();
    expect(sent[0]).toEqual([{ id: 'v1', version: 1, kind: 'notResult' }]); expect(accepted).toEqual(['rejected']);
  });
  it('STORY-127 partly saved: what was not saved is still ticked', async () => {
    const { store, codes } = await make([val('v1'), val('v2'), val('v3')], (a) => (a.id === 'v2' ? { id: a.id, ok: false, kind: 'failed' } : { id: a.id, ok: true, version: 2 }));
    store.tick(['v1', 'v2', 'v3'], true);
    expect(await store.save()).toBe(false);
    expect(store.state().note).toEqual({ k: 'partly', saved: 2, kept: 1 }); expect([...store.state().ticked]).toEqual(['v2']);
    expect(codes).toEqual(['review_save_failed']);
  });
  it.each([['rate_limited', 'limit'], ['not_allowed', 'refused'], ['no_answer', 'failed']] as const)('STORY-127 %s: nothing is lost, every tick stays', async (kind, note) => {
    const { store } = await make([val('v1'), val('v2')], (a) => ({ id: a.id, ok: false, kind }));
    store.tick(['v1', 'v2'], true); await store.save();
    expect(store.state().note).toEqual({ k: note }); expect(store.state().ticked.size).toBe(2);
  });
  it('STORY-127 somebody else answered: the row says so, loses its tick and leaves the count', async () => {
    const { store } = await make([val('v1'), val('v2'), val('v3')], (a) => (a.id === 'v1' ? { id: a.id, ok: false, kind: 'gone' } : { id: a.id, ok: true, version: 2 }));
    store.tick(['v1', 'v2'], true); await store.save();
    expect([...store.state().gone]).toEqual(['v1']); expect(store.state().left).toBe(1); expect(store.state().ticked.size).toBe(0);
    store.tick(['v1'], true);
    expect(store.state().ticked.size).toBe(0);
  });
  it('STORY-127 the ticks are locked while the save is on its way', async () => {
    const { store } = await make([val('v1'), val('v2')]);
    store.tick(['v1'], true);
    const saving = store.save();
    expect(store.state().saving).toBe(1);
    store.tick(['v2'], true); store.tick(['v1'], false);
    expect([...store.state().ticked]).toEqual(['v1']);
    expect(await store.save()).toBe(false);
    await saving;
  });
  it('STORY-127 a row that changed meanwhile loses its tick when the report is read again; the others keep theirs', async () => {
    const { store, next } = await make([val('v1'), val('v2')]);
    store.tick(['v1', 'v2'], true);
    next({ ok: true, values: [val('v1', { version: 2, valueOriginal: '14.1' }), val('v2'), val('v3')] });
    await store.refresh();
    expect([...store.state().ticked]).toEqual(['v2']); expect(store.state().left).toBe(2);
  });
  it('STORY-127 could not load, and offline, are told apart; a failed second reading keeps the list', async () => {
    const { store, next, codes } = await make([val('v1')]);
    store.tick(['v1'], true);
    next({ ok: false, code: 'offline' }); await store.refresh();
    expect(store.state().status).toBe('ready'); expect(store.state().ticked.size).toBe(1);
    await store.open('d1'); expect(store.state().status).toBe('offline');
    next({ ok: false, code: 'load_failed' }); await store.retry(); expect(store.state().status).toBe('error');
    expect(codes).toEqual(['review_load_failed', 'review_load_failed']);
  });
  it('STORY-127 leaving forgets everything, also an answer that comes later', async () => {
    const { store } = await make([val('v1')]);
    const again = store.refresh(); store.clear(); await again;
    expect(store.state().values).toEqual([]); expect(store.state().ticked.size).toBe(0);
  });
});

describe('STORY-127 a save belongs to its report (security-s127, 2)', () => {
  it('STORY-127 the answers go out under the report they were given for, also when another one is opened while the token is fetched', async () => {
    let giveToken: (t: string) => void = () => {}; let slow = false; const sent: [string, string[]][] = [];
    const store = createCheckAll({
      api: { ofReport: async () => ({ ok: true, values: [val('v1')] }), answerMany: async (_t, doc, a) => { sent.push([doc, a.map((x) => x.id)]); return a.map((x) => ({ id: x.id, ok: true as const, version: 2 })); } },
      token: () => (slow ? new Promise((r) => { giveToken = r; }) : Promise.resolve('t')),
    });
    await store.open('d1'); store.tick(['v1'], true);
    slow = true; const saving = store.save(); const give = giveToken;
    slow = false; await store.open('d2');
    give('t'); await saving;
    expect(sent).toEqual([['d1', ['v1']]]);
    expect([store.state().status, store.state().ticked.size]).toEqual(['ready', 0]);
  });
});

describe('STORY-127 the button under a group of clearly read rows', () => {
  const ids = ['v1', 'v2', 'v3'];
  const at = (o: Partial<Parameters<typeof groupButton>[1]> = {}) => groupButton(ids, { ticked: new Set(), forms: new Map(), gone: new Set(), picture: () => 'ready', seen: () => true, ...o });
  it('STORY-127 it works once every picture is there and every row was seen', () => {
    expect(at({ seen: (id) => id !== 'v3' })).toEqual({ k: 'look', n: 3 });
    expect(at({ picture: (id) => (id === 'v2' ? 'loading' : 'ready') })).toEqual({ k: 'look', n: 3 });
    expect(at()).toEqual({ k: 'tick', ids, others: false });
  });
  it('STORY-127 a row whose picture did not load is never in a group tick', () => { expect(at({ picture: (id) => (id === 'v2' ? 'failed' : 'ready') })).toEqual({ k: 'tick', ids: ['v1', 'v3'], others: true }); });
  it('STORY-127 some are ticked already: the others', () => { expect(at({ ticked: new Set(['v1']) })).toEqual({ k: 'tick', ids: ['v2', 'v3'], others: true }); });
  it('STORY-127 all ticked: a press takes back the plain ticks, not a row that was filled in', () => { expect(at({ ticked: new Set(ids), forms: new Map([['v1', { kind: 'notResult' }]]) })).toEqual({ k: 'ticked', n: 3, undo: ['v2', 'v3'] }); });
  it('STORY-127 a group of one has no button', () => { expect(groupButton(['v1'], { ticked: new Set(), forms: new Map(), gone: new Set(), picture: () => 'ready', seen: () => true })).toBeNull(); expect(at({ gone: new Set(['v1', 'v2']) })).toBeNull(); });
  it('STORY-127 groups follow the order of the rows', () => {
    const r = (id: string, heading?: string, pageNo = 1) => ({ value: val(id, { pageNo }), ...(heading ? { heading } : {}) });
    const ids = (rows: ReturnType<typeof r>[], size: number) => inGroups(rows, size).map((g) => g.map((x) => x.value.id));
    expect(ids(['v1', 'v2', 'v3', 'v4', 'v5'].map((x) => r(x)), 2)).toEqual([['v1', 'v2'], ['v3', 'v4'], ['v5']]); expect(inGroups([], 8)).toEqual([]);
    // a heading the app does not know stands above its own rows only, and a group never holds rows of two headings or two pages
    expect(ids([r('v1'), r('v2', 'Wellness Panel'), r('v3', 'Wellness Panel'), r('v4', 'Zyxin Study'), r('v5', 'Zyxin Study', 2)], 8)).toEqual([['v1'], ['v2', 'v3'], ['v4'], ['v5']]);
  });
});

/** A white page with black blocks where the type would be. */
function page(width: number, height: number, blocks: [x: number, y: number, w: number, h: number][]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  for (const [x, y, w, h] of blocks) for (let cy = y; cy < y + h; cy++) for (let cx = x; cx < x + w; cx++) for (let c = 0; c < 3; c++) data[(cy * width + cx) * 4 + c] = 0;
  return { data, width, height };
}
describe('STORY-127 a row is cut from the page, never redrawn', () => {
  const row: [number, number, number, number][] = [[50, 100, 150, 14], [400, 100, 30, 14], [480, 100, 40, 14]];
  const sheet = page(600, 300, [[40, 70, 200, 14], ...row, [50, 140, 90, 14]]);
  const box: [number, number, number, number] = [50 / 600, 98 / 300, 520 / 600, 116 / 300];
  it('STORY-127 the pieces are the name, the number and the unit, whole', () => {
    const cut = stripOf(sheet, box)!;
    expect(cut.letter).toBe(15); expect(cut.pieces).toHaveLength(3);
    const first = cut.pieces[0]!;
    expect(cut.x + first.x).toBeLessThanOrEqual(50); expect(cut.x + first.x + first.w).toBeGreaterThanOrEqual(200); expect(cut.x + first.x + first.w).toBeLessThan(400);
  });
  it('STORY-127 the margin ends at the row before and after, so no half line of another row is shown', () => {
    const close = page(600, 300, [[50, 79, 150, 14], ...row, [50, 119, 90, 14]]);
    const cut = stripOf(close, box)!;
    expect(cut.y).toBe(93); expect(cut.y + cut.h).toBe(119);
    const own = stripOf(page(600, 300, [[50, 96, 150, 24]]), box)!; // type that runs out of the stored box is kept
    expect(own.y).toBeLessThanOrEqual(96); expect(own.y + own.h).toBeGreaterThanOrEqual(120);
  });
  it('STORY-127 the heading is the line above; not when the row before stands there', () => {
    const cut = stripOf(sheet, box)!;
    const head = lineAbove(sheet, cut, 0)!;
    expect(head.y).toBeLessThanOrEqual(70); expect(head.y + head.h).toBeGreaterThanOrEqual(84);
    expect(lineAbove(sheet, cut, 90)).toBeNull();
  });
  it('STORY-127 a result the app missed is never shown as the heading of the next row', () => {
    const missed = page(600, 300, [[50, 70, 150, 14], [400, 70, 30, 14], ...row]);
    expect(lineAbove(missed, stripOf(missed, box)!, 0)).toBeNull();
  });
  it('STORY-127 letters are never smaller than asked: whole, then in pieces, then as large as fits, which is too small', () => {
    const cut = { w: 1000, letter: 30, pieces: [{ x: 0, w: 400 }, { x: 600, w: 100 }] };
    expect(fitStrip(cut, 600, 12, 15)).toEqual({ k: 'whole', scale: 0.5, letter: 15 });
    expect(fitStrip(cut, 300, 12, 15)).toEqual({ k: 'pieces', scale: 0.5, letter: 15 });
    expect(fitStrip(cut, 100, 12, 15)).toEqual({ k: 'small', scale: 0.4, letter: 7.5 }); // the name as large as it fits, the number as large as asked
    expect(fitStrip({ ...cut, pieces: [{ x: 0, w: 400 }] }, 300, 12, 15)).toEqual({ k: 'pieces', scale: 0.5, letter: 15 }); // only a name was printed
  });
  it('STORY-127 side by side the letters get a little smaller, never under the least, to keep the row on one line', () => {
    const cut = { w: 1000, letter: 30, pieces: [{ x: 0, w: 400 }, { x: 600, w: 100 }] };
    expect(fitStrip(cut, 251, 12, 15, 12)).toEqual({ k: 'pieces', scale: 0.476, letter: 14.28 });
    expect(fitStrip(cut, 300, 12, 15, 12)).toEqual({ k: 'pieces', scale: 0.5, letter: 15 });
    expect(fitStrip(cut, 210, 12, 15, 12)).toEqual({ k: 'pieces', scale: 0.5, letter: 15 }); // one line would be too small: two lines
  });
  it('STORY-127 a press finds the line of type under it, and nothing on white paper', () => {
    const at = lineAt(sheet, 0.5, 107 / 300)!;
    expect(at[0] * 600).toBeLessThanOrEqual(50); expect(at[2] * 600).toBeGreaterThanOrEqual(520); expect(at[1] * 300).toBeLessThanOrEqual(100); expect(at[3] * 300).toBeGreaterThanOrEqual(114);
    expect(lineAt(sheet, 0.5, 0.9)).toBeNull();
  });
});
