// Unit: runs the local ESLint rule (packages/i18n/src/eslint/no-literal-strings.ts) on good and bad JSX samples.
import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import rule from '../src/eslint/no-literal-strings.ts';
import plugin from '../src/eslint/index.ts';

const linter = new Linter({ configType: 'flat' });
const config = [{
  files: ['**/*.jsx'],
  languageOptions: { ecmaVersion: 'latest' as const, sourceType: 'module' as const, parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { fhr: { rules: { 'no-literal-strings': rule } } },
  rules: { 'fhr/no-literal-strings': 'error' as const },
}];
const lint = (code: string) => linter.verify(code, config, { filename: 'sample.jsx' });
const errors = (code: string) => lint(code).filter((m) => m.ruleId === 'fhr/no-literal-strings');
const parseErrors = (code: string) => lint(code).filter((m) => m.fatal);

describe('STORY-093 AC1 no-literal-strings rule: reports', () => {
  const bad: [string, string][] = [
    ['a JSX text node', `const a = <p>Hello</p>;`],
    ['text mixed with an expression', `const a = <p>Total: {n}</p>;`],
    ['a string literal in a JSX expression container', `const a = <p>{'Hello'}</p>;`],
    ['a template literal without expressions in a container', 'const a = <p>{`Hello`}</p>;'],
    ['title="..."', `const a = <Card title="Report" />;`],
    ['label="..."', `const a = <Field label="Name" />;`],
    ['placeholder="..."', `const a = <input placeholder="Search" />;`],
    ['accessibilityLabel="..."', `const a = <Pressable accessibilityLabel="Open" />;`],
    ['alt="..."', `const a = <img alt="A chart" />;`],
    ['aria-label="..."', `const a = <button aria-label="Close" />;`],
    ['a prop given a string in an expression container', `const a = <Card title={'Report'} />;`],
    ['a literal in a conditional inside a user-facing prop', `const a = <Card title={ok ? 'Yes' : t('x')} />;`],
    ['text in a nested element', `const a = <div><span>Save</span></div>;`],
  ];
  it.each(bad)('STORY-093 AC1 %s', (_name, code) => {
    expect(parseErrors(code)).toEqual([]);
    expect(errors(code)).toHaveLength(1);
  });

  it('STORY-093 AC1 reports the line of the offending node and every offender separately', () => {
    const code = `const a = (\n  <div>\n    <p>One</p>\n    <Card title="Two" />\n  </div>\n);`;
    const found = errors(code);
    expect(found.map((m) => m.line)).toEqual([3, 4]);
  });
});

describe('STORY-093 AC1 no-literal-strings rule: allows', () => {
  const good: [string, string][] = [
    ['a translated text node', `const a = <p>{t('home.title')}</p>;`],
    ['a translated user-facing prop', `const a = <Card title={t('home.title')} />;`],
    ['a variable in a text position', `const a = <p>{count}</p>;`],
    ['whitespace-only text between elements', `const a = (\n  <div>\n    <b>{t('a')}</b> <i>{t('b')}</i>\n  </div>\n);`],
    ['an empty alt (decorative image)', `const a = <img alt="" src={src} />;`],
    ['props that are not user-facing (testID, className, name, id, type, href)', `const a = <Icon name="home" testID="home-title" className="x" id="y" type="button" href="/a" />;`],
    ['a string that is not in JSX', `const KEY = 'home.title'; const a = <p>{t(KEY)}</p>;`],
    ['a translated aria-label', `const a = <button aria-label={t('common.close')} />;`],
  ];
  it.each(good)('STORY-093 AC1 %s', (_name, code) => {
    expect(parseErrors(code)).toEqual([]);
    expect(errors(code)).toEqual([]);
  });
});

describe('STORY-093 AC1 plugin wiring', () => {
  it('STORY-093 AC1 packages/i18n/src/eslint/index.ts exposes the rule as "no-literal-strings" for use as fhr/no-literal-strings', () => {
    expect(plugin.rules['no-literal-strings']).toBe(rule);
  });
});
