// STORY-134: what the phone decides by itself on the page that checks a report: which rows were really on the screen, how large a group is, and the picture of each row cut from a page. Made-up pages, no native module.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { layoutOf } from '../src/review/check/layout.ts';
import { newlySeen, type Ends, type Place } from '../src/review/check/seen.ts';
import { createPictures, type Strip, type StripRow } from '../src/review/pictures.ts';

vi.mock('react-native', () => ({ useWindowDimensions: () => ({ width: 412, height: 915, fontScale: 1 }) }));
vi.mock('../modules/fhr-pdf/base64.ts', () => ({ encodeBase64Async: async () => 'AA==' }));

describe('STORY-134 a row counts as seen only when it was wholly on the screen', () => {
  const places = (o: Record<string, [number, number]>) => new Map<string, Place>(Object.entries(o).map(([k, [y, h]]) => [k, { y, h }]));
  const look = (p: ReturnType<typeof places>, top: number, height: number, o: { seen?: string[]; ready?: (id: string) => boolean; ends?: Map<string, Ends> } = {}) => newlySeen(p, { top, height }, new Set(o.seen ?? []), o.ready ?? (() => true), o.ends ?? new Map());
  it('STORY-134 half a row is not seen, the whole row is, and a row is told once', () => {
    const p = places({ a: [0, 200], b: [200, 200], c: [400, 200] });
    expect(look(p, 0, 300)).toEqual(['a']);
    expect(look(p, 0, 400)).toEqual(['a', 'b']);
    expect(look(p, 200, 400, { seen: ['a', 'b'] })).toEqual(['c']);
    expect(look(p, 199.5, 200)).toEqual(['b']); // half a pixel is rounding
  });
  it('STORY-134 a row whose picture is not there yet does not count, however long it is looked at', () => {
    const p = places({ a: [0, 200] });
    expect(look(p, 0, 800, { ready: () => false })).toEqual([]);
    expect(look(p, 0, 800)).toEqual(['a']);
  });
  it('STORY-134 a row taller than the window: both of its ends were on the screen, in any order', () => {
    const p = places({ tall: [100, 900] }); const ends = new Map<string, Ends>();
    expect(look(p, 50, 600, { ends })).toEqual([]);   // its top
    expect(look(p, 300, 600, { ends })).toEqual([]);  // its middle
    expect(look(p, 420, 600, { ends })).toEqual(['tall']);
  });
  it('STORY-134 nothing is seen before the window has a height, and a row with no height does not count', () => {
    expect(look(places({ a: [0, 200] }), 0, 0)).toEqual([]); expect(look(places({ a: [0, 0] }), 0, 800)).toEqual([]);
  });
  it.each([[false, 1, 5], [false, 1.3, 5], [false, 1.5, 3], [false, 2, 3], [true, 1, 3], [true, 2, 3]])('STORY-134 Calm %s, text %d: %d rows to a group', (calm, scale, rows) => { expect(layoutOf(calm, scale).group).toBe(rows); });
});

const W = 1240; const H = 1754;
/** A page with a line of type (a row of dark blocks) at each height given. */
function pageWith(lines: number[]): Uint8Array {
  const d = new Uint8Array(W * H * 4).fill(255);
  for (const y of lines) for (let yy = y; yy < y + 18; yy++) for (const [from, to] of [[120, 420], [640, 700], [800, 860], [960, 1080]] as const) for (let x = from; x < to; x++) if (x % 12 < 7) { const i = (yy * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = 20; }
  return d;
}
const at = (id: string, y: number, o: Partial<StripRow> = {}): StripRow => ({ id, pageNo: 1, bbox: [110 / W, (y - 3) / H, 1100 / W, (y + 21) / H], printedHeading: null, ...o });

describe('STORY-134 the picture of every row, cut from its page', () => {
  let calls: string[]; let cuts: number[][]; let drawFails: number[];
  const native = (lines: Record<number, number[]>) => ({
    createTemp: async () => '/cache/file.pdf',
    render: async (_p: string, i: number) => { calls.push(`render ${i + 1}`); if (drawFails.includes(i + 1)) throw new Error('no'); return { width: W, height: H, path: `/cache/p${i + 1}.png` }; },
    removeTemp: async (p: string) => { calls.push(`remove ${p}`); },
    pixels: async (p: string) => { calls.push(`pixels ${p}`); return pageWith(lines[Number(/p(\d)/.exec(p)![1])]!); },
    cut: async (_p: string, r: number[]) => { cuts.push(r); return Array.from({ length: r.length / 4 }, (_, i) => `PNG${i}`); },
  });
  const sign = vi.fn(async () => ({ ok: true as const, url: 'https://files.invalid/x' }));
  const pictures = (lines: Record<number, number[]>) => createPictures({ sign } as never, async () => 'tok', () => native(lines), () => '/cache');
  const all = async (p: ReturnType<typeof pictures>, rows: StripRow[], live = () => true) => { const out = new Map<string, Strip | null>(); await p.strips('d1', rows, rows, (id, s) => { out.set(id, s); }, live); return out; };
  beforeEach(() => { calls = []; cuts = []; drawFails = []; sign.mockClear(); vi.stubGlobal('fetch', async () => new Response(new Uint8Array([1]))); });

  it('STORY-134 a page is drawn once for all its rows, the file is asked for once, and the pieces are pictures in memory', async () => {
    const out = await all(pictures({ 1: [300, 360], 2: [300] }), [at('a', 300), at('b', 360), at('c', 300, { pageNo: 2 })]);
    expect(calls.filter((c) => c.startsWith('render'))).toEqual(['render 1', 'render 2']);
    expect(sign).toHaveBeenCalledTimes(1);
    expect([...out.keys()]).toEqual(['a', 'b', 'c']);
    for (const s of out.values()) { expect(s!.src).toMatch(/^data:image\/png;base64,/); expect(s!.cut.w).toBeGreaterThan(900); }
    expect(cuts[0]).toHaveLength(8);
  });
  it('STORY-134 a row with no place on the page, and the rows of a page that cannot be drawn, have no picture; the others do', async () => {
    drawFails = [2];
    const out = await all(pictures({ 1: [300] }), [at('a', 300), at('none', 0, { bbox: null }), at('bad', 300, { pageNo: 2 })]);
    expect(out.get('a')).not.toBeNull(); expect(out.get('none')).toBeNull(); expect(out.get('bad')).toBeNull();
  });
  it('STORY-134 left meanwhile: nothing is given to the screen any more', async () => {
    const out = await all(pictures({ 1: [300, 360] }), [at('a', 300), at('b', 360)], () => false);
    expect(out.size).toBe(0);
  });
  it('STORY-134 the pressed row of a page is found for its frame, and nothing where nothing is printed', async () => {
    const p = pictures({ 1: [300] });
    const row = await p.rowAt('d1', 1, 0.3, 308 / H);
    expect(row!.y * H).toBeGreaterThan(280); expect(row!.y * H).toBeLessThanOrEqual(300);
    expect(await p.rowAt('d1', 1, 0.3, 0.8)).toBeNull();
  });
  it('STORY-134 leaving removes the file and every page picture', async () => {
    const p = pictures({ 1: [300] }); await all(p, [at('a', 300)]); await p.dispose();
    expect(calls.filter((c) => c.startsWith('remove')).sort()).toEqual(['remove /cache/file.pdf', 'remove /cache/p1.png']);
  });
});
