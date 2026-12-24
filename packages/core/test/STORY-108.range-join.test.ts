// STORY-108: which lines under a range are joined to it, and which make it end in "…". No bound is stored for a range that goes on, whether or not it was joined.
import { describe, expect, it } from 'vitest';
import { parsePage } from '../src/extraction/parse.ts';
import { cells, pageOf, type Row } from './helpers/page.ts';

const under = (text: string): Row => cells('', '', '', text);
const first = (...r: Row[]) => parsePage(pageOf(r))[0]!;
const hdl = (range: string, ...more: Row[]) => first(cells('HDL Cholesterol', '45', 'mg/dL', range), ...more);

describe('STORY-108 joining the lines of a range', () => {
  it.each(['Female: > 50', 'Women above 50', 'Desirable: 60 and above', 'High risk: < 35', 'Post-menopausal: 45 - 80', '50 - 80 mg/dL', 'Age 60 years & above: > 45'])('STORY-108 "%s" is joined', (line) => {
    expect(hdl('> 40', under(line))).toMatchObject({ ref_range_text: `> 40; ${line}`, ref_low: null, ref_high: null, range_continues: true });
  });

  it.each(['Interpret with history', 'Female: see note 2', 'Desirable: > 60 protects the heart', 'Revised on 12-03-2025', 'Fasting sample'])('STORY-108 "%s" is not joined: the first line ends in "…"', (line) => {
    expect(hdl('> 40', under(line))).toMatchObject({ ref_range_text: '> 40\u2026', ref_low: null, ref_high: null, range_continues: true });
  });

  it('STORY-108 a band, then a line that is none: nothing is joined, the first line ends in "…"', () => {
    expect(hdl('> 40', under('Female: > 50'), under('Interpret with history')).ref_range_text).toBe('> 40\u2026');
  });

  it('STORY-108 a label in the name column that is no test name, beside a limit: not taken as the next row, "…"', () => {
    expect(hdl('> 40', cells('Smokers', '', '', '35 - 50')).ref_range_text).toBe('> 40\u2026');
  });

  it('STORY-108 a method note beside a band is left out of the range', () => {
    expect(hdl('> 40', cells('Method: Direct', '', '', 'Female: > 50')).ref_range_text).toBe('> 40; Female: > 50');
  });

  it('STORY-108 a unit alone and a method note alone after a band do not end the range', () => {
    expect(hdl('> 40', under('Female: > 50'), cells('Method: Direct'), under('(mg/dL)'), under('Desirable: > 60')).ref_range_text).toBe('> 40; Female: > 50; Desirable: > 60');
  });

  it('STORY-108 the next result ends the range', () => {
    const out = parsePage(pageOf([cells('HDL Cholesterol', '45', 'mg/dL', '> 40'), under('Female: > 50'), cells('Total Cholesterol', '182', 'mg/dL', 'below 200')]));
    expect(out.map((r) => [r.ref_range_text, r.ref_high])).toEqual([['> 40; Female: > 50', null], ['below 200', 200]]);
  });

  it('STORY-108 a page footer and a column header end the range', () => {
    expect(hdl('> 40', under('Female: > 50'), under('Page 1 of 2')).ref_range_text).toBe('> 40; Female: > 50');
    expect(hdl('> 40', under('Female: > 50'), cells('Test', 'Result', 'Unit', 'Reference Range'), under('Desirable: > 60')).ref_range_text).toBe('> 40; Female: > 50');
  });

  it('STORY-108 a line far below is not part of the range', () => {
    const page = pageOf([cells('HDL Cholesterol', '45', 'mg/dL', '> 40'), under('Female: > 50'), under('Desirable: > 60')]);
    for (const i of page.items) if (i.text === 'Desirable: > 60') i.y += 40;
    expect(parsePage(page)[0]?.ref_range_text).toBe('> 40; Female: > 50');
  });

  it('STORY-108 what was joined is part of where the value is on the page', () => {
    expect(hdl('> 40', under('Female: > 50')).bbox[3]).toBeGreaterThan(hdl('> 40').bbox[3]);
  });

  it('STORY-108 control: a reversed range stays unread, whatever is under it', () => {
    expect(hdl('50 - 40', under('Female: 60 - 50'))).toMatchObject({ ref_range_text: null, range_reversed: true });
  });
});
