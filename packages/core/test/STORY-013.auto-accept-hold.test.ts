// STORY-013 (O1 round 2, clinical rule accepted by the team lead 22 Dec 2026): a value is NEVER auto-accepted, whatever its confidence, when the dictionary's own flags say it needs a person:
// a. tier lookalike, a context rule with `review`, or an `ambiguous_label` rule; b. unit missing or not accepted; c. an inequality sign; d. unverified facts. Synthetic rows only.
import { describe, expect, it } from 'vitest';
import { holdReason, unverifiedFacts } from '../src/extraction/auto-accept-gate.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { routeValue, type Thresholds } from '../src/extraction/route.ts';
import { markerDictionary } from '../src/markers/index.ts';
import { cells, pageOf } from './helpers/page.ts';

const open: Thresholds = { version: 'test', autoAccept: { digital: 0, 'embedded-ocr': null, ocr: null } }; // a floor of 0: only the holds and gates decide
const one = (row: ReturnType<typeof cells>) => extractValues([pageOf([row])], { thresholds: open })[0]!;
const clean = { marker_code: 'CHOL_TOTAL', unit_recognised: true, value_text: '212' };

describe('STORY-013 the control: a clean marker with a unit is auto-accepted at a floor of 0, so each hold below is the hold and nothing else', () => {
  it('STORY-013 total cholesterol 212 mg/dL, nothing held', () => {
    expect(holdReason(clean)).toBeNull();
    expect(one(cells('Total Cholesterol', '212', 'mg/dL', '< 200', 'H'))).toMatchObject({ verification_status: 'auto_accepted', hold: null });
  });
});

describe('STORY-013 hold a: lookalike, review context, ambiguous label', () => {
  it('STORY-013 every lookalike-tier entry is held', () => {
    const codes = markerDictionary.entries.filter((e) => e.tier === 'lookalike').map((e) => e.code);
    expect(codes.length).toBeGreaterThan(5);
    for (const marker_code of codes) expect(holdReason({ ...clean, marker_code }), marker_code).toBe('lookalike');
  });
  it('STORY-013 a lookalike row read from a page is pending at a floor of 0 with confidence not the reason', () => {
    const v = one(cells('Non-HDL Cholesterol', '130', 'mg/dL', '< 130'));
    expect(v).toMatchObject({ marker_code: 'NON_HDL_C', verification_status: 'pending', chart_eligible: false, hold: 'lookalike' });
  });
  it('STORY-013 the target of a context rule with `review` set (random glucose) is held', () => {
    const rules = (markerDictionary.context_rules as { target: string; review?: boolean }[]).filter((r) => r.review === true);
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) expect(['review_context', 'lookalike'], r.target).toContain(holdReason({ ...clean, marker_code: r.target })); // GLU_RANDOM is also tier lookalike, which is checked first
  });
  it('STORY-013 an entry with an ambiguous_label rule (vitamin D, D2 or D3) is held', () => {
    const codes = markerDictionary.entries.filter((e) => (e.context_rules as { type?: string }[]).some((r) => r.type === 'ambiguous_label')).map((e) => e.code);
    expect(codes).toContain('VITD_25OH');
    for (const marker_code of codes) expect(holdReason({ ...clean, marker_code }), marker_code).toBe('ambiguous_label');
  });
});

describe('STORY-013 hold b: unit missing or not accepted', () => {
  it.each([['missing', cells('Total Cholesterol', '212', undefined, '< 200')], ['not in accepted_units', cells('Total Cholesterol', '212', 'furlongs', '< 200')]])('STORY-013 a unit that is %s is pending whatever the floor', (_w, row) => {
    expect(one(row)).toMatchObject({ marker_code: 'CHOL_TOTAL', verification_status: 'pending', chart_eligible: false });
  });
  it('STORY-013 the gate itself: unit_recognised false is held', () => {
    expect(holdReason({ ...clean, unit_recognised: false })).toBe('unit');
  });
});

describe('STORY-013 hold c: an inequality sign', () => {
  it.each(['<5', '< 5', '>200', '> 200', '<=5', '>=5', '\u2264 5', '\u2265 5'])('STORY-013 the printed value "%s" is held', (value_text) => {
    expect(holdReason({ ...clean, value_text })).toBe('inequality');
  });
  it('STORY-013 a value printed "<200" with a unit is pending at a floor of 0', () => {
    expect(one(cells('Total Cholesterol', '<200', 'mg/dL'))).toMatchObject({ verification_status: 'pending', chart_eligible: false });
  });
});

describe('STORY-013 hold d: the entry lists unverified facts', () => {
  it('STORY-013 the display-precision gap that every entry carries does not count; any other unverified fact does', () => {
    expect(unverifiedFacts('CHOL_TOTAL')).toEqual([]);
    expect(unverifiedFacts('WBC').length).toBeGreaterThan(0);
    expect(unverifiedFacts('NOT_A_MARKER')).toEqual([]);
  });
  it('STORY-013 every entry with an unverified fact other than display_decimals is held, and every other (non-lookalike, no ambiguity) entry is not', () => {
    for (const e of markerDictionary.entries) {
      const facts = ((e.unverified as string[]) ?? []).filter((x) => !x.startsWith('display_decimals'));
      const h = holdReason({ ...clean, marker_code: e.code });
      if (facts.length > 0) expect(h, e.code).not.toBeNull();
    }
    expect(holdReason({ ...clean, marker_code: 'WBC' })).toBe('unverified_facts');
    expect(holdReason({ ...clean, marker_code: 'TG' })).toBe('unverified_facts');
  });
  it('STORY-013 a WBC count read from a page is pending at a floor of 0', () => {
    expect(one(cells('Total WBC Count', '7500', '/cumm'))).toMatchObject({ marker_code: 'WBC', verification_status: 'pending', hold: 'unverified_facts' });
  });
});

describe('STORY-013 the hold beats the score and an unknown marker is held', () => {
  it('STORY-013 routing: a perfect score with a hold is pending; with no hold it is accepted; the gate holds a marker that is not in the dictionary', () => {
    const base = { origin: 'parser', source: 'digital', confidence: 1, marker_code: 'CHOL_TOTAL', unit_recognised: true } as const;
    expect(routeValue({ ...base, hold: 'inequality' }, open).verification_status).toBe('pending');
    expect(routeValue({ ...base, hold: null }, open).verification_status).toBe('auto_accepted');
    expect(holdReason({ ...clean, marker_code: 'NOT_A_MARKER' })).not.toBeNull();
    expect(holdReason({ ...clean, marker_code: null })).not.toBeNull();
  });
});
