// STORY-006, STORY-007, STORY-001 (S5-A6): the catalogue holds every string of "Add a report" on the web, with the placeholders the screens fill (docs/design/reviews/s5-a6-web-upload.md, B). The wording belongs to design and
// compliance, so this test checks that each key exists, is filled in and uses only its placeholders; it pins only what the stories name or the rules need: the sentence of the removed pages (STORY-007 AC7: "2 pages removed (blank pages)"),
// that "safe" is gone from the refusals (design B5), and that the old key `upload.working` no longer says "safe to keep". Contract: docs/testing/s5/S5-A6.md.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const u = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../locales/en/upload.json'), 'utf8')) as { upload: Record<string, unknown> }).upload;
const get = (k: string): unknown => k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown> | undefined)?.[p], u);
const NEEDED: Record<string, string[]> = {
  madeSmaller: ['before', 'after'], sizeMb: ['n'], sizeKb: ['n'], notOptimised: [], notOptimisedChip: [], pagesKeptRemoved_one: ['count', 'removed'], pagesKeptRemoved_other: ['count', 'removed'], blankRemoved_one: ['count'], blankRemoved_other: ['count'], removedPages_one: [], removedPages_other: ['count'], readyPages_one: ['count'], readyPages_other: ['count'],
  offlineSave: [], saveFailed: [], tooLargeTitle: [], tooLargeBody: ['limit', 'size'], tooLargeBodyNoLimit: [], 'refused.cannotOpen': [], 'refused.encrypted': [], 'refused.unreadable': [], 'refused.too_many_pages': [], 'refused.too_many_objects': [], 'refused.too_large': [], 'refused.timeout': [],
  'refused.verification_failed': [], 'refused.bad_pages': [], refusedTitle: [], notAllowed: [], unsupportedType: [], heic: [], folder: [], noOcrYet: [], chooseAnother: [], cancel: [], saveReport: [], saved: [], done: [], saving: [], open: [], working: [], pageUnavailable: [],
};

describe('STORY-006 the upload keys exist, are filled in, and use only their placeholders', () => {
  it.each(Object.entries(NEEDED))('STORY-006 upload.%s has text with the placeholders %j', (key, vars) => {
    const v = get(key); expect(typeof v, key).toBe('string'); const s = v as string; expect(s.trim().length, key).toBeGreaterThan(2);
    for (const x of vars) expect(s, `${key} has {{${x}}}`).toContain(`{{${x}}}`); for (const m of s.matchAll(/\{\{(\w+)\}\}/g)) expect(vars, `${key} uses only its placeholders`).toContain(m[1]);
    expect(s, key).not.toMatch(/undefined|null|\[object|TODO/);
  });
  it('STORY-007 AC7 the removed pages sentence is the story\'s: "2 pages removed (blank pages)" and one page the singular', () => {
    expect((get('removedPages_other') as string).replace('{{count}}', '2')).toBe('2 pages removed (blank pages).'); expect(get('removedPages_one')).toMatch(/^1 page removed/);
  });
  it('STORY-006 design B5 no refusal says "safe", and the progress line does not either: a person\'s own report is not dangerous', () => {
    for (const k of Object.keys(NEEDED).filter((x) => x.startsWith('refused.') || x === 'working')) expect(get(k) as string, k).not.toMatch(/\bsafe\b|\bdanger|\bvirus|\bmalicious/i);
  });
  it('STORY-006 A-3 the size limit and the file size are in MB with the same unit as the sizes line (1 MB is 1,000,000 bytes)', () => {
    expect(get('sizeMb')).toBe('{{n}} MB'); expect(get('tooLargeBody') as string).toMatch(/\{\{limit\}\} MB[\s\S]*\{\{size\}\} MB/);
  });
  it('STORY-006 the English "Not optimised" chip is the word of OD-013', () => { expect(get('notOptimisedChip')).toBe('Not optimised'); });
});
