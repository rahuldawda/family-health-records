// STORY-010 AC-1, AC-2, AC-5 and SEC-A9-10 (S5-A9): "the same report again" by content, decided on the device by the pure rule in packages/core/src/extraction/duplicates.ts.
//   isContentDuplicate(a: ContentKey, b: ContentKey) -> boolean, ContentKey = { date: string | null; lab: string | null; values: { markerCode: string; normalised: number }[] }
//   normaliseLab(s) -> string.   Not here (S6-A1): the photo-against-PDF case and the on-screen warning. Synthetic data only (fixtures/reports/*/expected.json and invented values).
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isContentDuplicate, normaliseLab, type ContentKey } from '../src/extraction/duplicates.ts';
import { normaliseValue } from '../src/extraction/units.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const key = (o: Partial<ContentKey> = {}): ContentKey => ({ date: '2026-03-14', lab: 'Example Diagnostics Lab', values: [{ markerCode: 'CHOL_TOTAL', normalised: 5.48 }, { markerCode: 'TG', normalised: 1.9 }, { markerCode: 'HDL', normalised: 1.1 }], ...o });
const fixtureKey = (short: string): ContentKey => {
  const dir = readdirSync(join(ROOT, 'fixtures/reports')).find((n) => n.startsWith(`${short}-`));
  if (!dir) throw new Error(`no fixture ${short}`);
  const e = JSON.parse(readFileSync(join(ROOT, 'fixtures/reports', dir, 'expected.json'), 'utf8')) as { document: { date: string; lab_name: string }; values: { marker_code: string; value: number | null; unit: string }[] };
  return { date: e.document.date, lab: e.document.lab_name, values: e.values.filter((v) => v.value !== null).map((v) => ({ markerCode: v.marker_code, normalised: v.value as number })) };
};

describe('STORY-010 AC-1 the same date, the same lab and the same pairs are the same report', () => {
  it('STORY-010 AC-1 same date, same lab, same (marker code, normalised value) pairs: a content duplicate', () => {
    expect(isContentDuplicate(key(), key())).toBe(true);
    expect(isContentDuplicate(key(), key({ values: [...key().values] }))).toBe(true);
  });
  it('STORY-010 AC-1 the lab is compared after case and spacing are removed: double spaces, tabs, a non-breaking space, leading and trailing space', () => {
    for (const lab of ['example diagnostics lab', 'EXAMPLE DIAGNOSTICS LAB', 'Example  Diagnostics   Lab', 'Example\tDiagnostics\tLab', 'Example\u00a0Diagnostics\u00a0Lab', '  Example Diagnostics Lab  ', '\nExample Diagnostics Lab\n']) {
      expect(isContentDuplicate(key(), key({ lab })), JSON.stringify(lab)).toBe(true);
      expect(isContentDuplicate(key({ lab }), key()), `${JSON.stringify(lab)} reversed`).toBe(true);
    }
    expect(normaliseLab('  Example\u00a0 Diagnostics\tLab ')).toBe(normaliseLab('example diagnostics lab'));
  });
  it('STORY-010 AC-1 the pairs are a set: order does not matter, and the same pair twice counts once', () => {
    const v = key().values;
    expect(isContentDuplicate(key({ values: [...v].reverse() }), key())).toBe(true);
    expect(isContentDuplicate(key({ values: [v[2]!, v[0]!, v[1]!] }), key({ values: [v[1]!, v[2]!, v[0]!] }))).toBe(true);
    expect(isContentDuplicate(key({ values: [...v, v[0]!] }), key()), 'a pair listed twice is one pair').toBe(true);
    expect(isContentDuplicate(key(), key({ values: [...v, v[1]!, v[1]!] }))).toBe(true);
  });
  it('STORY-010 AC-1 values compare on the normalised value: the same result printed with two spellings of its unit is the same pair', () => {
    const a = normaliseValue({ markerCode: 'CHOL_TOTAL', value: '212', unit: 'mg/dL' }); const b = normaliseValue({ markerCode: 'CHOL_TOTAL', value: '212', unit: 'mg/dl' });
    expect(a.value_normalised, 'the dictionary normalises 212 mg/dL').not.toBeNull();
    expect(b.value_normalised).toBe(a.value_normalised);
    const pair = (n: number | null) => ({ markerCode: 'CHOL_TOTAL', normalised: n as number });
    expect(isContentDuplicate(key({ values: [pair(a.value_normalised)] }), key({ values: [pair(b.value_normalised)] }))).toBe(true);
    const other = normaliseValue({ markerCode: 'CHOL_TOTAL', value: '213', unit: 'mg/dL' });
    expect(isContentDuplicate(key({ values: [pair(a.value_normalised)] }), key({ values: [pair(other.value_normalised)] })), '213 is not 212').toBe(false);
  });
});

describe('STORY-010 AC-2 anything that differs is not a duplicate', () => {
  it('STORY-010 AC-2 same date and lab, one value different: not a duplicate', () => {
    const v = key().values;
    for (let i = 0; i < v.length; i++) {
      const changed = v.map((x, j) => (j === i ? { ...x, normalised: x.normalised + 0.01 } : x));
      expect(isContentDuplicate(key(), key({ values: changed })), `value ${i} changed`).toBe(false);
    }
  });
  it('STORY-010 AC-2 one pair extra or missing: not a duplicate, in both directions', () => {
    const v = key().values;
    expect(isContentDuplicate(key(), key({ values: v.slice(0, 2) }))).toBe(false);
    expect(isContentDuplicate(key({ values: v.slice(0, 2) }), key())).toBe(false);
    expect(isContentDuplicate(key(), key({ values: [...v, { markerCode: 'LDL', normalised: 3.2 }] }))).toBe(false);
    expect(isContentDuplicate(key(), key({ values: [v[0]!, v[1]!, { markerCode: 'LDL', normalised: v[2]!.normalised }] })), 'the same number under another marker is another pair').toBe(false);
  });
  it('STORY-010 AC-2 the same pairs on a different date, or at a different lab: not a duplicate', () => {
    expect(isContentDuplicate(key(), key({ date: '2026-03-15' }))).toBe(false);
    expect(isContentDuplicate(key(), key({ date: '2025-03-14' }))).toBe(false);
    expect(isContentDuplicate(key(), key({ lab: 'Sample Path Labs' }))).toBe(false);
    expect(isContentDuplicate(key(), key({ lab: 'Example Diagnostics Lab 2' })), 'a longer name is another lab').toBe(false);
  });
  it('STORY-010 AC-2 the story\'s edge: a morning and an evening glucose on the same date at the same lab, different values: no flag', () => {
    const morning = { date: '2026-06-01', lab: 'Example Diagnostics Lab', values: [{ markerCode: 'GLU_FASTING', normalised: 5.1 }] };
    const evening = { ...morning, values: [{ markerCode: 'GLU_FASTING', normalised: 7.9 }] };
    expect(isContentDuplicate(morning, evening)).toBe(false);
    expect(isContentDuplicate(evening, morning)).toBe(false);
  });
});

describe('STORY-010 AC-5 a report with no date, no lab or no values is never flagged', () => {
  it('STORY-010 AC-5 no date on one side, the other side or both: false, although everything else is equal', () => {
    expect(isContentDuplicate(key({ date: null }), key())).toBe(false);
    expect(isContentDuplicate(key(), key({ date: null }))).toBe(false);
    expect(isContentDuplicate(key({ date: null }), key({ date: null }))).toBe(false);
    expect(isContentDuplicate(key({ date: '' }), key({ date: '' }))).toBe(false);
  });
  it('STORY-010 AC-5 no lab (null, empty, whitespace only, non-breaking spaces only), on either side or both: false', () => {
    for (const lab of [null, '', '   ', '\t\n', '\u00a0\u00a0']) {
      expect(isContentDuplicate(key({ lab }), key()), JSON.stringify(lab)).toBe(false);
      expect(isContentDuplicate(key(), key({ lab })), `${JSON.stringify(lab)} second`).toBe(false);
      expect(isContentDuplicate(key({ lab }), key({ lab })), `${JSON.stringify(lab)} both`).toBe(false);
    }
  });
  it('STORY-010 AC-5 both date and lab missing: false', () => { expect(isContentDuplicate(key({ date: null, lab: null }), key({ date: null, lab: null }))).toBe(false); });
  it('STORY-010 AC-5 no values on one side or both: not compared on values, so false (two empty reports are not "the same")', () => {
    expect(isContentDuplicate(key({ values: [] }), key())).toBe(false);
    expect(isContentDuplicate(key(), key({ values: [] }))).toBe(false);
    expect(isContentDuplicate(key({ values: [] }), key({ values: [] }))).toBe(false);
  });
});

describe('STORY-010 on the fixtures\' expected.json (synthetic reports): the rule on real shapes', () => {
  it('STORY-010 AC-1 fx01 against itself is a duplicate; fx36, which repeats fx01, is a duplicate of it on content', () => {
    expect(isContentDuplicate(fixtureKey('fx01'), fixtureKey('fx01'))).toBe(true);
    expect(isContentDuplicate(fixtureKey('fx36'), fixtureKey('fx01'))).toBe(true);
    expect(isContentDuplicate(fixtureKey('fx01'), fixtureKey('fx36'))).toBe(true);
  });
  it('STORY-010 AC-2 fx01 against fx23 (the same day and kind of test at another lab) is not; against fx38, fx25, fx26 and fx02 (other dates or content) neither', () => {
    for (const other of ['fx23', 'fx38', 'fx25', 'fx26', 'fx02']) expect(isContentDuplicate(fixtureKey('fx01'), fixtureKey(other)), other).toBe(false);
  });
});

describe('STORY-010 SEC-A9-10 the rule stays on the device and returns only a boolean', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it('STORY-010 SEC-A9-10 with fetch, WebSocket, XMLHttpRequest, localStorage, sessionStorage and indexedDB stubbed to throw, isContentDuplicate and normaliseLab run and call none of them', () => {
    const boom = vi.fn(() => { throw new Error('a duplicate check must not touch this'); });
    const poison = new Proxy({}, { get: boom, set: boom, has: boom, ownKeys: boom });
    vi.stubGlobal('fetch', boom); vi.stubGlobal('WebSocket', boom); vi.stubGlobal('XMLHttpRequest', boom); vi.stubGlobal('localStorage', poison); vi.stubGlobal('sessionStorage', poison); vi.stubGlobal('indexedDB', poison);
    const r = isContentDuplicate(key(), key()); const s = normaliseLab(' A  b ');
    expect(boom).not.toHaveBeenCalled();
    expect(r).toBe(true); expect(typeof r).toBe('boolean'); expect(typeof s).toBe('string');
  });
  it('STORY-010 SEC-A9-10 the return value is exactly true or false for every case above: no derived key, no object', () => {
    for (const [a, b] of [[key(), key()], [key({ date: null }), key()], [key(), key({ lab: 'x' })], [key({ values: [] }), key()]] as const) expect([true, false]).toContain(isContentDuplicate(a, b));
  });
  it('STORY-010 SEC-A9-10 neither input is changed by the rule (any sort it needs is on copies)', () => {
    const a = key({ values: [{ markerCode: 'TG', normalised: 2 }, { markerCode: 'CHOL_TOTAL', normalised: 5 }] }); const before = JSON.stringify(a);
    isContentDuplicate(a, a); expect(JSON.stringify(a)).toBe(before);
  });
  it('STORY-010 SEC-A9-10 source scan: duplicates.ts imports no client, logger, timer or storage, and names none of them', () => {
    const src = readFileSync(join(ROOT, 'packages/core/src/extraction/duplicates.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, ''); // code only: comments may name what the file must not use
    const imports = [...src.matchAll(/^\s*import[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]!);
    for (const i of imports) expect(i, `import ${i}`).toMatch(/^\.\.?\/(age|trash)\.ts$|^\.\/[a-z-]+\.ts$/);
    for (const bad of [/log-codes/, /logger/, /\bfetch\b/, /XMLHttpRequest/, /WebSocket/, /setTimeout|setInterval|requestAnimationFrame/, /localStorage|sessionStorage|indexedDB|caches\b/, /\bconsole\b/, /\bpost\(|family-api/]) {
      expect(bad.test(src), `duplicates.ts matches ${bad}`).toBe(false);
    }
  });
});
