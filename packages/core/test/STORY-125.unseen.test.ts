// STORY-125, security review of 1 Jan 2027: nothing unseen in a name, the same list as the database; the codes of the dictionary fit the form the database takes; an answer with nothing to read is not sent.
// Names and values are invented.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { markerDictionary, ownTestFields, readingOf, validateOwnTest } from '../src/index.ts';
import { withoutUnseen } from '../src/extraction/unseen.ts';

const sql = readFileSync(new URL('../../../backend/supabase/migrations/20261223090000_own_test_name.sql', import.meta.url), 'utf8');
const inDatabase = (): RegExp => {
  const cls = /create function app\.without_unseen[\s\S]*?regexp_replace\(p_text, '(\[[^']*\])'/.exec(sql)![1]!;
  return new RegExp(cls.replace(/\\U([0-9A-F]{8})/g, (_, h: string) => `\\u{${Number.parseInt(h, 16).toString(16)}}`), 'u');
};
const now = { valueOriginal: '12', unitOriginal: 'zz/mL', refRangeText: null, refLow: null, refHigh: null };

describe('STORY-125 characters nobody sees in a name', () => {
  it('STORY-125 the app removes exactly what the database refuses', () => {
    const db = inDatabase(); const differ: string[] = [];
    for (let c = 1; c <= 0xe1000; c++) {
      if (c >= 0xd800 && c <= 0xdfff) continue;
      const ch = String.fromCodePoint(c);
      if (db.test(ch) !== (withoutUnseen(ch) !== ch)) differ.push(c.toString(16));
    }
    expect(differ).toEqual([]);
  });
  it('STORY-125 the table\u2019s own check has the same list', () => {
    const lists = [...sql.matchAll(/\[\\u0000-\\u001F\\u007F-\\u009F\\u00AD[^\]]*\]/g)].map((m) => m[0]);
    expect([lists.length, new Set(lists).size]).toEqual([2, 1]);
  });
  it.each(['\u200e', '\u200f', '\u061c', '\u00ad', '\u200b', '\u202e', '\u2066', '\ufeff', '\u{e0041}'])('STORY-125 %j is taken out of a typed name, and out of the name that is suggested', (c) => {
    const typed = validateOwnTest({ name: `Canary${c} Index`, value: '12', unit: 'zz/mL', range: '' });
    expect(typed.ok && typed.body.p_own_test_name).toBe('Canary Index');
    expect(ownTestFields({ ...now, printedName: `Canary${c} Index`, printedSample: 'urine' }).name).toBe('Canary Index, urine');
  });
  it('STORY-125 a line break is a space; joiners and letters of every script stay', () => {
    expect(withoutUnseen('Canary\u2028Index')).toBe('Canary Index');
    for (const s of ['\u0915\u094d\u200d\u0937', '\u0c95\u0ccd\u200c\u0cb7', '\u03b2-2 Canary (Gl. 50%) #']) expect(withoutUnseen(s)).toBe(s);
  });
  it('STORY-125 a name of nothing but such characters is missing', () => {
    expect(validateOwnTest({ name: '\u200e\u2060', value: '12', unit: '', range: '' })).toEqual({ ok: false, issues: { name: 'missing' } });
  });
});

describe('STORY-125 what the database asks of a code and a result', () => {
  it('STORY-125 every code of the dictionary has the form the database takes', () => {
    const form = new RegExp(/p_code ~ '([^']+)'/.exec(sql)![1]!);
    expect(markerDictionary.entries.filter((e) => !form.test(e.code)).map((e) => e.code)).toEqual([]);
  });
  it.each(['', ' ', '\u00a0', '\u3000'])('STORY-125 a result of %j is never sent', (value) => {
    expect(readingOf({ kind: 'own', fields: { name: 'Canary Index', value, unit: '', range: '' } }).ok).toBe(false);
    expect(readingOf({ kind: 'listed', fields: { markerCode: 'CHOL', value, unit: 'mg/dL' }, range: '' }).ok).toBe(false);
  });
});
