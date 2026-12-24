// STORY-108: a result's stored range words come only from its own value line. Where anything says the printed range goes on, above or below, the words end in "…", there are no limits
// and no status, and the value is held. No text of another line is ever stored.
import { describe, expect, it } from 'vitest';
import { parsePage, type PositionedText, type TextItem } from '../src/extraction/parse.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { parseThresholds } from '../src/extraction/route.ts';
import raw from '../src/extraction/thresholds.json' with { type: 'json' };
import { cells, pageOf, type Row } from './helpers/page.ts';

const under = (text: string): Row => cells('', '', '', text);
const read = (...r: Row[]) => parsePage(pageOf(r));
const hdl = (range: string, ...more: Row[]) => read(cells('HDL Cholesterol', '45', 'mg/dL', range), ...more)[0]!;
const tc = cells('Total Cholesterol', '182', 'mg/dL', 'below 200');
const cutOff = (words: string) => ({ ref_range_text: `${words}\u2026`, ref_low: null, ref_high: null, range_continues: true });

describe('STORY-108 a range that goes on below the value line', () => {
  it.each(['Female: > 50', 'Interpret with history', 'Desirable: > 60 protects the heart', '240 and above', 'Smokers 35 - 50'])('STORY-108 "%s" under the range: the own words and "…"', (line) => {
    expect(hdl('> 40', under(line))).toMatchObject(cutOff('> 40'));
  });

  it.each(['(Calculated)', 'CLIA', 'Borderline', 'Fasting', 'Direct', '(mg/dL)'])('STORY-108 "%s" in the value column of a band line does not end the look', (word) => {
    expect(hdl('> 40', cells('', word, '', 'Female: > 50'))).toMatchObject(cutOff('> 40'));
    expect(hdl('> 40', cells('', word), under('Female: > 50'))).toMatchObject(cutOff('> 40'));
  });

  it.each(['Method: Direct', 'Borderline', 'Fasting', 'Adult Male'])('STORY-108 "%s" in the name column is no next result', (name) => {
    expect(hdl('> 40', cells(name, '', '', 'Female: > 50'))).toMatchObject(cutOff('> 40'));
  });

  it('STORY-108 a label that is no test name and has no result of its own is no next result', () => {
    expect(hdl('> 40', cells('Smokers', '', '', '35 - 50'))).toMatchObject(cutOff('> 40'));
  });

  it('STORY-108 the words of a range with no limits read ("Desirable: < 200") get "…" too', () => {
    expect(hdl('Desirable: > 40', under('Borderline: 35 - 40'))).toMatchObject(cutOff('Desirable: > 40'));
    expect(hdl('Male:', under('40 - 50'))).toMatchObject(cutOff('Male:'));
  });

  it('STORY-108 a range longer than can be stored is cut to 200 characters', () => {
    const long = `below 200 ${'x'.repeat(189)}`;
    expect(hdl(long, under('Female: > 50')).ref_range_text).toHaveLength(200);
  });

  it.each([
    ['another result', [cells('Total Cholesterol', '182', 'mg/dL', 'below 200')]],
    ['another result with a word for a value and no range', [cells('Unknown Thing', 'Negative'), under('Female: > 50')]],
    ['another result with no range', [cells('VLDL Cholesterol', '30', 'mg/dL'), under('Desirable < 100')]],
    ['a result named in brackets', [cells('(Calculated) VLDL', '30', 'mg/dL', 'Desirable < 100')]],
    ['the name line of the next test, then its bands', [cells('Total Cholesterol'), under('Desirable: < 200')]],
    ['a column header', [cells('Test', 'Result', 'Unit', 'Reference Range'), under('Female: > 50')]],
    ['a page footer', [under('Page 1 of 2'), under('Female: > 50')]],
    ['a comment in the name column', [cells('Please correlate clinically')]],
    ['a unit alone', [under('(mg/dL)')]],
  ])('STORY-108 control: %s under the range leaves it whole', (_what, more) => {
    expect(hdl('> 40', ...more)).toMatchObject({ ref_range_text: '> 40', ref_low: 40, range_continues: false });
  });

  it('STORY-108 a line far below is not part of the range', () => {
    const page = pageOf([cells('HDL Cholesterol', '45', 'mg/dL', '> 40'), under('Female: > 50')]);
    for (const i of page.items) if (i.text === 'Female: > 50') i.y += 40;
    expect(parsePage(page)[0]).toMatchObject({ ref_range_text: '> 40', ref_low: 40 });
  });
});

describe('STORY-108 a range that begins above the value line', () => {
  it.each([['Male:', '12 - 15'], ['Male: 13 - 17', '12 - 15'], ['13 - 17 (Fasting)', 'Female: 12 - 15']])('STORY-108 "%s" above "%s": the own words and "…"', (above, own) => {
    expect(read(under(above), cells('Haemoglobin', '13.5', 'g/dL', own))[0]).toMatchObject(cutOff(own));
  });

  it('STORY-108 also under an earlier result: the line between cannot be settled', () => {
    expect(read(tc, under('Male: 13 - 17'), cells('Haemoglobin', '13.5', 'g/dL', '12 - 15'))[1]).toMatchObject(cutOff('12 - 15'));
  });

  it.each([
    ['nothing but the column header', []],
    ['another result', [tc]],
    ['a panel name', [cells('LIPID PROFILE')]],
    ['a column caption with no number', [under('Biological Interval')]],
    ['a date', [under('05-01-2026')]],
  ])('STORY-108 control: %s above the value line', (_what, above) => {
    expect(read(...above, cells('Haemoglobin', '13.5', 'g/dL', '12 - 15')).at(-1)).toMatchObject({ ref_range_text: '12 - 15', ref_low: 12, ref_high: 15 });
  });
});

describe('STORY-108 a range that may go on over a page break', () => {
  const hb = cells('Haemoglobin', '13.5', 'g/dL', '13.0 - 17.0');
  const two = (row: Row) => extractValues([pageOf([hb]), pageOf([row], { page: 2 })], { source: 'digital' })[0];

  it.each(['Female: 12.0 - 15.0', '240 and above'])('STORY-108 the next page opens with "%s" in the range column: no bound, "…", held', (line) => {
    expect(two(under(line))).toMatchObject({ ref_range_text: '13.0 - 17.0\u2026', ref_low: null, ref_high: null, verification_status: 'pending' });
  });

  it('STORY-108 also with a word in the value column on that line', () => {
    expect(two(cells('', 'CLIA', '', 'Female: 12.0 - 15.0'))).toMatchObject({ ref_low: null, verification_status: 'pending' });
  });

  it.each([['*', null], ['L', 'L'], ['H', 'H']])('STORY-108 a "%s" beside the value: only the laboratory\'s own letter is kept over the break', (mark, flag) => {
    const starred = pageOf([cells('Haemoglobin', '12.5', 'g/dL', '13.0 - 17.0', mark)]);
    const [v] = extractValues([starred, pageOf([under('Female: 12.0 - 15.0')], { page: 2 })], { source: 'digital' });
    expect(v).toMatchObject({ flag, ref_low: null, ref_range_text: '13.0 - 17.0\u2026' });
  });

  it('STORY-108 control: with no page break the "*" still reads against the limits', () => {
    expect(extractValues([pageOf([cells('Haemoglobin', '12.5', 'g/dL', '13.0 - 17.0', '*')])], { source: 'digital' })[0]).toMatchObject({ flag: 'L', ref_low: 13 });
  });

  it.each([
    ['another result', cells('HDL Cholesterol', '45', 'mg/dL', '> 40')],
    ['a comment', cells('End of report')],
    ['a date', under('05-01-2026')],
    ['a reference number', under('Ref. No 12 - 345')],
    ['a fasting note', under('Fasting: 10-12 hrs')],
  ])('STORY-108 control: the next page opens with %s', (_what, row) => {
    expect(two(row)).toMatchObject({ ref_range_text: '13.0 - 17.0', ref_low: 13, ref_high: 17 });
  });
});

// At the shipped floor a range that is not read also lowers the confidence below it, so only a floor out of the way shows that the hold alone keeps the value back.
describe('STORY-108 a cut range is held for that reason', () => {
  const LOW = parseThresholds({ ...raw, autoAcceptOn: true, autoAccept: { ...raw.autoAccept, digital: 0.01 } });
  const gate = (...pages: PositionedText[]) => extractValues(pages, { source: 'digital', thresholds: LOW })[0];
  const hb = cells('Haemoglobin', '13.5', 'g/dL', '13.0 - 17.0');

  it('STORY-108 control: the same row uncut passes the gate', () => {
    expect(gate(pageOf([hb]))).toMatchObject({ hold: null, verification_status: 'auto_accepted' });
  });

  it.each([
    ['a band below', [pageOf([hb, under('Female: 12.0 - 15.0')])]],
    ['a band above', [pageOf([under('Male:'), hb])]],
    ['a page break', [pageOf([hb]), pageOf([under('Female: 12.0 - 15.0')], { page: 2 })]],
  ])('STORY-108 with everything else right, %s holds it as range_second_line', (_what, pages) => {
    expect(gate(...pages)).toMatchObject({ hold: 'range_second_line', verification_status: 'pending', chart_eligible: false });
  });
});

// ---------- the property: whatever the layout, the stored words are the row's own line's words, with or without "…"; a band line directly above or below is never passed over in silence
function random(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}
const NAMES = ['Haemoglobin', 'RBC Count', 'HDL Cholesterol', 'Total Cholesterol', 'TSH', 'Creatinine', 'Some Unlisted Test', '(Calculated) VLDL', 'Method A Value', 'High Value Test'];
const LABELS = ['', 'Male: ', 'Female: ', 'Desirable: ', 'High: ', 'Child: ', 'Age above 60 years: ', 'Newborn '];
const WORDS = ['(Calculated)', 'CLIA', 'Borderline', 'Fasting'];

describe('STORY-108 property: only the own line is stored, and a band beside it is never silent', () => {
  it('STORY-108 over 4000 generated layouts', () => {
    const bad: string[] = [];
    let cutRows = 0; let wholeRows = 0;
    for (let seed = 1; seed <= 4000; seed++) {
      const r = random(seed);
      const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)]!;
      const items: TextItem[] = [];
      const put = (text: string, x: number, y: number) => { if (text) items.push({ text, x, y, w: text.length * 5, h: 9 }); };
      put('Test', 40, 40); put('Result', 270, 40); put('Unit', 350, 40); put('Reference Range', 455, 40);
      // each printed line of the table: its height, the words in the range column, and whether it is a result line
      const lines: { y: number; range: string; result: boolean }[] = [];
      let y = 60; let n = 0;
      const blocks = 2 + Math.floor(r() * 3);
      for (let b = 0; b < blocks; b++) {
        const count = 1 + Math.floor(r() * 3);
        const at = Math.floor(r() * count);
        const bare = r() < 0.3;
        const spacing = 10 + Math.floor(r() * 9);
        for (let k = 0; k < count; k++, y += spacing) {
          const isValue = k === at;
          const a = 10 + n++;
          const range = isValue && bare ? '' : `${pick(LABELS)}${a}.1 - ${a}.9`;
          put(range, 455, y);
          if (isValue) { put(pick(NAMES), 40, y); put(pick(['45', '5.2', 'Negative', '<0.5']), 270, y); put(pick(['mg/dL', 'g/dL', '']), 350, y); }
          else if (r() < 0.2) put(pick(WORDS), 270, y);
          lines.push({ y, range, result: isValue });
        }
        if (r() < 0.3) y += 30;
      }
      for (const row of parsePage({ page: 1, width: 595, height: 842, items, images: [] })) {
        if (row.ref_range_text === null) continue;
        const own = lines.findIndex((l) => l.result && Math.abs(l.y - row.value_bbox[1] * 842) < 2);
        const words = row.ref_range_text.replace(/\u2026$/, '');
        if (words !== lines[own]!.range) bad.push(`seed ${seed}: stored "${row.ref_range_text}" for "${lines[own]!.range}"`);
        const cut = words !== row.ref_range_text;
        if (cut) cutRows++; else wholeRows++;
        const beside = [lines[own - 1], lines[own + 1]].some((l) => l && !l.result && l.range !== '' && Math.abs(l.y - lines[own]!.y) <= 20);
        if (beside && (!cut || row.ref_low !== null || row.ref_high !== null)) bad.push(`seed ${seed}: silent beside a band line, "${row.ref_range_text}"`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
    expect(Math.min(cutRows, wholeRows), 'the generator must make both').toBeGreaterThan(500);
  });
});
