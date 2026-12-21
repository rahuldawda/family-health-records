// STORY-090 AC1 (S5-B1): the catalogue holds the disclaimer string. The wording is the compliance-reviewer's and lives in packages/i18n/locales/en/disclaimer.json; this test never repeats it. It checks only what the story
// names: the English text includes "not a medical device" and "consult a doctor" (any letter case), under the key the footer uses, with nothing to fill in, in the bundled catalogue (no network).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createI18n } from '../src/index.ts';

const raw = JSON.parse(readFileSync(resolve(import.meta.dirname, '../locales/en/disclaimer.json'), 'utf8')) as { disclaimer?: { footer?: unknown; [k: string]: unknown } };
const file = raw.disclaimer ?? {};
const MUST = [/not a medical device/i, /consult a doctor/i];

describe('STORY-090 AC1 the disclaimer string', () => {
  it('STORY-090 AC1 disclaimer.json holds { disclaimer: { footer } } (the app key is disclaimer.footer, as the other catalogue files nest their keys), a plain non-empty string', () => {
    expect(typeof file.footer).toBe('string');
    expect((file.footer as string).trim().length).toBeGreaterThan(10);
  });
  it('STORY-090 AC1 its English text includes "not a medical device" and "consult a doctor"', () => {
    for (const re of MUST) expect(file.footer as string).toMatch(re);
  });
  it('STORY-090 AC1 it is one line of plain text with nothing to fill in: no placeholder, no markup, no line break', () => {
    expect(file.footer as string).not.toMatch(/\{\{|<[^>]+>|\n/);
  });
  it('STORY-090 AC1 the app reads it from the bundled catalogue under disclaimer.footer, in the Indian English locale as well, and it is not the key', () => {
    for (const locale of ['en', 'en-IN']) {
      const t = createI18n({ locale }).t('disclaimer.footer');
      expect(t, locale).toBe(file.footer);
      expect(t).not.toBe('disclaimer.footer');
    }
  });
  it('STORY-090 AC1 the pseudo-locale (long, accented text) still gives a string for the key, so the footer can be checked at length', () => {
    const t = createI18n({ locale: 'en-XA' }).t('disclaimer.footer');
    expect(t).not.toBe('disclaimer.footer');
    expect(t.length).toBeGreaterThan((file.footer as string).length);
  });
  it('STORY-090 AC1 the key lives only in disclaimer.json: common.json no longer has it (two sources for one key would let one hide the other)', () => {
    const common = JSON.parse(readFileSync(resolve(import.meta.dirname, '../locales/en/common.json'), 'utf8')) as { disclaimer?: unknown };
    expect(common.disclaimer).toBeUndefined();
  });
  it('STORY-090 AC1 every string of disclaimer.json is plain text (the onboarding step and About keys are tested with their own PRs)', () => {
    const walk = (o: unknown): string[] => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(walk) : []);
    for (const s of walk(file)) expect(s).not.toMatch(/<[^>]+>/);
  });
});
