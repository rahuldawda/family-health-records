// STORY-108 (clinical review of the line join): the lines joined to a range never come from another row. Any line with something in the value column ends the run; where the lines
// above that row may be its own, nothing is joined and the first line ends in "…". The same for a range that may go on over a page break.
import { describe, expect, it } from 'vitest';
import { parsePage, type PositionedText, type TextItem } from '../src/extraction/parse.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';

const under = (text: string): Row => cells('', '', '', text);
const read = (...r: Row[]) => parsePage(pageOf(r));
const of = (r: ReturnType<typeof read>) => r.map((v) => [v.ref_range_text, v.ref_low, v.ref_high, v.range_continues]);

describe('STORY-108 the run of lines ends at the next result', () => {
  it('STORY-108 a result with no range on its own line ends it, and nothing is joined', () => {
    const out = read(cells('Total Cholesterol', '210', 'mg/dL', '< 200'), under('High: > 240'), cells('VLDL Cholesterol', '30', 'mg/dL'), under('Desirable < 100'));
    expect(of(out)).toEqual([['< 200\u2026', null, null, true], [null, null, null, false]]);
  });

  it('STORY-108 centred ranges: the next test\'s upper line is not ours', () => {
    const out = read(cells('Haemoglobin', '13.5', 'g/dL', '13.0 - 17.0'), under('Male: 4.5 - 5.5'), cells('RBC Count', '5.0', 'million/cumm'), under('Female: 3.8 - 4.8'));
    expect(out[0]).toMatchObject({ ref_range_text: '13.0 - 17.0\u2026', ref_low: null, ref_high: null });
  });

  it('STORY-108 three centred lines: neither row is given a range that looks whole', () => {
    const out = read(cells('Haemoglobin', '13.5', 'g/dL', '13.0 - 17.0'), under('Male: 4.5 - 5.5'), cells('RBC Count', '5.0', 'million/cumm', 'Female: 3.8 - 4.8'), under('Child: 4.0 - 5.2'));
    expect(out.map((r) => r.ref_range_text)).toEqual(['13.0 - 17.0\u2026', 'Female: 3.8 - 4.8\u2026']);
  });

  it('STORY-108 two results that open their bands the same way are both joined', () => {
    const out = read(cells('Haemoglobin', '13.5', 'g/dL', 'Male: 13 - 17'), under('Female: 12 - 15'), cells('RBC Count', '5.0', 'million/cumm', 'Male: 4.5 - 5.5'), under('Female: 3.8 - 4.8'));
    expect(out.map((r) => r.ref_range_text)).toEqual(['Male: 13 - 17; Female: 12 - 15', 'Male: 4.5 - 5.5; Female: 3.8 - 4.8']);
  });

  it.each(['Negative', 'Not detected', '5,5', '<0.5'])('STORY-108 a result "%s" with no range ends the run too', (value) => {
    const out = read(cells('HDL Cholesterol', '45', 'mg/dL', '> 40'), cells('Unknown Thing', value), under('Female: > 50'));
    expect(out[0]?.ref_range_text).toBe('> 40');
  });

  it('STORY-108 a name line between the bands and the next value: nothing is joined', () => {
    const out = read(cells('HDL Cholesterol', '45', 'mg/dL', '> 40'), under('Female: > 50'), cells('Total Cholesterol'), cells('', '182', 'mg/dL'));
    expect(out[0]).toMatchObject({ ref_range_text: '> 40\u2026', ref_low: null });
  });

  it('STORY-108 nothing is joined from below a line of the name column that is no note: it may be a result this parser cannot read', () => {
    expect(read(cells('HDL Cholesterol', '45', 'mg/dL', '> 40'), cells('Urine Colour Pale yellow'), under('Female: > 50'))[0]?.ref_range_text).toBe('> 40');
    expect(read(cells('HDL Cholesterol', '45', 'mg/dL', '> 40'), under('Female: > 50'), cells('Colour Pale yellow'), under('Desirable: > 60'))[0]?.ref_range_text).toBe('> 40\u2026');
    expect(read(cells('HDL Cholesterol', '45', 'mg/dL', '> 40'), under('Female: > 50'), cells('Please correlate clinically'))[0]?.ref_range_text).toBe('> 40; Female: > 50');
  });

  it.each(['(Calculated) VLDL', 'Method A Cholesterol', 'Methylmalonic Acid'])('STORY-108 a result row named "%s" leaves the limits of the row above', (name) => {
    const out = read(cells('Total Cholesterol', '182', 'mg/dL', 'below 200'), cells(name, '30', 'mg/dL', 'Desirable < 100'));
    expect(out[0]).toMatchObject({ ref_range_text: 'below 200', ref_high: 200, range_continues: false });
  });
});

const pdfPage = (page: number, ...r: Row[]): PositionedText => pageOf(r, { page });
describe('STORY-108 a range that may go on over a page break', () => {
  const hb = cells('Haemoglobin', '13.5', 'g/dL', '13.0 - 17.0');
  const values = (...pages: PositionedText[]) => extractValues(pages, { source: 'digital' });

  it('STORY-108 the next page opens with a line in the range column and no value: no bound, "…", held', () => {
    const [v] = values(pdfPage(1, hb), pdfPage(2, under('Female: 12.0 - 15.0')));
    expect(v).toMatchObject({ ref_range_text: '13.0 - 17.0\u2026', ref_low: null, ref_high: null, verification_status: 'pending' });
  });

  it.each([
    ['another result', cells('HDL Cholesterol', '45', 'mg/dL', '> 40')],
    ['a comment', cells('End of report')],
    ['a date', under('05-01-2026')],
  ])('STORY-108 control: the next page opens with %s', (_what, row) => {
    expect(values(pdfPage(1, hb), pdfPage(2, row))[0]).toMatchObject({ ref_range_text: '13.0 - 17.0', ref_low: 13, ref_high: 17 });
  });
});

// ---------- the property: whatever the layout, the words stored for a row come from no line at or below the next row's value line
function random(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
const NAMES = ['Haemoglobin', 'RBC Count', 'HDL Cholesterol', 'Total Cholesterol', 'TSH', 'Blood Urea', 'Creatinine', 'Some Unlisted Test', '(Calculated) VLDL', 'Method A Value', 'High Value Test'];
const LABELS = ['', 'Male: ', 'Female: ', 'Desirable: ', 'High: ', 'Child: ', 'Age above 60 years: ', 'Newborn '];

describe('STORY-108 property: no words from at or below the next row\'s value line', () => {
  it('STORY-108 over 4000 generated layouts', () => {
    const bad: string[] = [];
    let joined = 0;
    for (let seed = 1; seed <= 4000; seed++) {
      const r = random(seed);
      const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)]!;
      const items: TextItem[] = [];
      const put = (text: string, x: number, y: number) => { if (text) items.push({ text, x, y, w: text.length * 5, h: 9 }); };
      put('Test', 40, 40); put('Result', 270, 40); put('Unit', 350, 40); put('Reference Range', 455, 40);
      const words: { text: string; y: number }[] = [];
      const valueYs: number[] = [];
      let y = 60; let n = 0;
      const blocks = 2 + Math.floor(r() * 3);
      for (let b = 0; b < blocks; b++) {
        const lines = 1 + Math.floor(r() * 4);
        const at = Math.floor(r() * lines); // the value line's place among the block's lines: top, centred or bottom
        const bare = r() < 0.3; // the value line prints no range of its own
        const jitter = pick([0, 0, 0, 3, -3]);
        const spacing = 10 + Math.floor(r() * 9);
        for (let k = 0; k < lines; k++, y += spacing) {
          const isValue = k === at;
          if (!(isValue && bare)) {
            const a = 10 + n++;
            const text = `${pick(LABELS)}${a}.1 - ${a}.9`;
            put(text, 455, y); words.push({ text, y });
          }
          if (!isValue) continue;
          put(pick(NAMES), 40, y + jitter); put(pick(['45', '5.2', 'Negative', '<0.5']), 270, y + jitter); put(pick(['mg/dL', 'g/dL', '']), 350, y + jitter);
          valueYs.push(y + jitter);
        }
        if (r() < 0.3) y += 30;
      }
      for (const row of parsePage({ page: 1, width: 595, height: 842, items, images: [] })) {
        if (row.ref_range_text === null) continue;
        const own = row.value_bbox[1] * 842;
        const next = valueYs.filter((v) => v > own + 2.5).sort((a, b) => a - b)[0] ?? Infinity;
        const pieces = row.ref_range_text.replace(/\u2026$/, '').split('; ');
        if (pieces.length > 1) joined++;
        for (const piece of pieces.slice(1)) {
          const from = words.find((w) => w.text === piece);
          if (!from || from.y >= next - 2.5) bad.push(`seed ${seed}: "${row.ref_range_text}"`);
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(joined, 'the generator must make layouts where lines are joined').toBeGreaterThan(200);
  });
});
