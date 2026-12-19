// Unit: key checker (packages/i18n/src/check-keys.ts), the runtime (packages/i18n/src/index.ts) and the real repository scan.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkKeys, checkRepo, extractUsedKeys, findConcatenation, flattenCatalogue } from '../src/check-keys.ts';
import { createI18n, pseudoLocalize } from '../src/index.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');

describe('STORY-093 AC2 key checker: pure functions', () => {
  it('STORY-093 AC2 flattenCatalogue turns nested JSON into dotted keys and folds plural suffixes into one key', () => {
    const keys = flattenCatalogue({
      home: { title: 'Family Health Records', tagline: 'x' },
      common: { pages_one: '{{count}} page', pages_other: '{{count}} pages' },
    });
    expect(keys).toEqual(['common.pages', 'home.tagline', 'home.title']);
  });

  it('STORY-093 AC2 extractUsedKeys finds t("..."), t(\'...\'), i18n.t(...) and i18nKey="..." with static keys, with or without options', () => {
    const src = [
      `const a = t('home.title');`,
      `const b = t("common.pages", { count: 2 });`,
      `const c = i18n.t('home.tagline');`,
      `const d = <Trans i18nKey="legal.disclaimer" />;`,
      `const e = something.format('not.a.key');`,
      `const f = split('a.b');`,
    ].join('\n');
    expect(extractUsedKeys(src).sort()).toEqual(['common.pages', 'home.tagline', 'home.title', 'legal.disclaimer']);
  });

  it('STORY-093 AC2 checkKeys reports a used key missing from the catalogue', () => {
    expect(checkKeys({ catalogueKeys: ['a.b'], usedKeys: ['a.b', 'a.c'] })).toEqual({ missing: ['a.c'], unused: [] });
  });

  it('STORY-093 AC2 checkKeys reports a catalogue key that no code uses (unused keys fail)', () => {
    expect(checkKeys({ catalogueKeys: ['a.b', 'a.old'], usedKeys: ['a.b'] })).toEqual({ missing: [], unused: ['a.old'] });
  });

  it('STORY-093 AC2 checkKeys is clean when both sets are equal, whatever the order or duplicates', () => {
    expect(checkKeys({ catalogueKeys: ['b', 'a'], usedKeys: ['a', 'b', 'a'] })).toEqual({ missing: [], unused: [] });
  });

  it('STORY-093 AC3 findConcatenation flags t() joined with + (either side) and a template literal wrapping t(), by line number', () => {
    const src = [
      `const ok = t('a.b', { name });`,
      `const bad1 = t('a.b') + name;`,
      `const bad2 = name + t('a.b');`,
      'const bad3 = `${t(\'a.b\')} ${name}`;',
    ].join('\n');
    expect(findConcatenation(src)).toEqual([2, 3, 4]);
  });
});

describe('STORY-093 AC2 key checker: the repository', () => {
  it('STORY-093 AC2 every key used in apps/ and packages/ui exists in packages/i18n/locales/en/*.json and every catalogue key is used', () => {
    const r = checkRepo(repoRoot);
    expect(r.missing, 'keys used in code but not in the catalogue').toEqual([]);
    expect(r.unused, 'catalogue keys no code uses').toEqual([]);
    expect(r.usedKeys.length, 'the scan must see the smoke screen keys').toBeGreaterThanOrEqual(3);
  });

  it('STORY-093 AC3 no source file in apps/ or packages/ui builds a user-facing string by concatenating t() results', () => {
    expect(checkRepo(repoRoot).concatenations).toEqual([]);
  });

  it('STORY-093 AC2 the CLI exits 0 and prints "ok" when the repo is clean (the same check CI runs)', () => {
    const r = spawnSync(process.execPath, [resolve(repoRoot, 'packages/i18n/src/check-keys.ts')], { cwd: repoRoot, encoding: 'utf8' });
    expect(r.stdout.trim()).toBe('ok');
    expect(r.status).toBe(0);
  });
});

describe('STORY-093 AC3 plurals and placeholders', () => {
  it('STORY-093 AC3 common.pages renders "1 page" for 1 and "2 pages" for 2 and "0 pages" for 0 in English', () => {
    const i = createI18n({ locale: 'en' });
    expect(i.t('common.pages', { count: 1 })).toBe('1 page');
    expect(i.t('common.pages', { count: 2 })).toBe('2 pages');
    expect(i.t('common.pages', { count: 0 })).toBe('0 pages');
  });

  it('STORY-093 AC3 en-IN and en-US resolve to the English catalogue; an unknown locale falls back to English', () => {
    for (const locale of ['en-IN', 'en-US', 'fr']) expect(createI18n({ locale }).t('common.pages', { count: 2 })).toBe('2 pages');
  });

  it('STORY-093 AC3 the smoke-screen keys exist: home.title is "Family Health Records" and home.tagline is not empty', () => {
    const i = createI18n({ locale: 'en' });
    expect(i.t('home.title')).toBe('Family Health Records');
    expect(i.t('home.tagline').trim().length).toBeGreaterThan(5);
  });

  it('STORY-093 AC3 values are interpolated through placeholders: a catalogue value uses {{count}} rather than a concatenated number', () => {
    const i = createI18n({ locale: 'en', resources: { en: { x: { n_one: '{{count}} item', n_other: '{{count}} items', hello: 'Hello {{name}}' } } } });
    expect(i.t('x.n', { count: 1 })).toBe('1 item');
    expect(i.t('x.n', { count: 5 })).toBe('5 items');
    expect(i.t('x.hello', { name: 'Asha' })).toBe('Hello Asha');
  });

  it('STORY-093 AC3 interpolated values are not HTML-escaped (names such as O\'Brien and & stay as typed)', () => {
    const i = createI18n({ locale: 'en', resources: { en: { x: { hello: 'Hello {{name}}' } } } });
    expect(i.t('x.hello', { name: "O'Brien & Sons" })).toBe("Hello O'Brien & Sons");
  });
});

describe('STORY-093 AC5 missing keys', () => {
  const resources = { en: { a: { b: 'English text' } }, hi: {} };

  it('STORY-093 AC5 in development a missing key shows the key name (never blank)', () => {
    const i = createI18n({ locale: 'hi', isDev: true, resources });
    expect(i.t('a.b')).toBe('a.b');
    expect(createI18n({ locale: 'en', isDev: true }).t('does.not.exist')).toBe('does.not.exist');
  });

  it('STORY-093 AC5 in production a key missing in the locale shows the English text', () => {
    expect(createI18n({ locale: 'hi', isDev: false, resources }).t('a.b')).toBe('English text');
  });

  it('STORY-093 AC5 in production a key missing everywhere shows the key name, never an empty string', () => {
    const out = createI18n({ locale: 'en', isDev: false }).t('does.not.exist');
    expect(out).toBe('does.not.exist');
  });
});

describe('STORY-093 pseudo-locale en-XA (generated at runtime from English)', () => {
  it('STORY-093 pseudoLocalize replaces every ASCII letter with an accented one, keeps {{placeholders}} intact and is deterministic', () => {
    const out = pseudoLocalize('Hello {{name}}, you have {{count}} pages');
    expect(out).toContain('{{name}}');
    expect(out).toContain('{{count}}');
    expect(out.replace(/\{\{[^}]*\}\}/g, '')).not.toMatch(/[A-Za-z]/);
    expect(pseudoLocalize('Hello {{name}}, you have {{count}} pages')).toBe(out);
  });

  it('STORY-093 pseudoLocalize makes plain English text about 35% longer (between 25% and 60%)', () => {
    const src = 'Family Health Records';
    const out = pseudoLocalize(src);
    expect(out.length).toBeGreaterThanOrEqual(Math.ceil(src.length * 1.25));
    expect(out.length).toBeLessThanOrEqual(Math.floor(src.length * 1.6));
  });

  it('STORY-093 locale en-XA renders the English catalogue through the pseudo-localiser, plurals included', () => {
    const i = createI18n({ locale: 'en-XA' });
    expect(i.t('home.title')).toBe(pseudoLocalize('Family Health Records'));
    expect(i.t('home.title')).not.toBe('Family Health Records');
    const two = i.t('common.pages', { count: 2 });
    const one = i.t('common.pages', { count: 1 });
    expect(two).toContain('2');
    expect(two).not.toContain('{{');
    expect(two).not.toBe('2 pages');
    expect(one).toContain('1');
    expect(one).not.toBe(two);
  });
});
