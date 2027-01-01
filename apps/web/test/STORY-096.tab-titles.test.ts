// STORY-096 (web unit; docs/security/S5-B4-plan.md: no name in the tab title): the browser keeps every tab title in its history, and may send that history to the browser's own account. So a tab title is fixed words: no person, no report with its date, no test, no value.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = resolve(import.meta.dirname, '../src');
const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
/** Every `<PageTitle ...>words</PageTitle>` of the app: its file, its attributes and its words. */
const titles = files.flatMap((f) => [...readFileSync(join(src, f), 'utf8').matchAll(/<PageTitle((?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*)>([\s\S]*?)<\/PageTitle>/g)].map((m) => ({ f, attrs: m[1]!, words: m[2]!.trim() })));
/** One catalogue line without a part to fill in, or a choice between such lines. */
const fixed = (expr: string): boolean => {
  const e = expr.trim(); const choice = /^([^?]+?) \? (.+?) : (.+)$/.exec(e);
  return choice ? fixed(choice[2]!) && fixed(choice[3]!) : /^t\('[\w.]+'\)$/.test(e);
};
const inBraces = (words: string) => words.replace(/^\{([\s\S]*)\}$/, '$1');

// headings whose words come from a variable that holds one of a few fixed lines, looked at by hand: file, the variable and the source line that says so
const LOOKED_AT: [string, string, RegExp][] = [
  ['App.tsx', '{<JoiningText />}', /function JoiningText\(\)[^\n]*(\n[^\n]*){0,3}t\('[\w.]+'\)/],
  ['CalmTab.tsx', '{title}', /const title = \{ home: t\('calm\.tab\.home'\), reports: t\('calm\.tab\.reports'\), trends: t\('calm\.tab\.trends'\) \}\[p\.tab\];/],
  ['InviteScreens.tsx', '{title}', /const title = kind === 'expired' \? t\('[\w.]+'\) : kind === 'used' \? t\('[\w.]+'\) : kind === 'member' \? t\('[\w.]+'\) : t\('[\w.]+'\);/],
  ['LookChoiceScreen.tsx', '{title}', /const title = setup \? t\('[\w.]+'\) : t\('[\w.]+'\);/],
  ['OwnerExit.tsx', '{title}', /const title = p\.kind === 'transfer' \? t\('[\w.]+'\) : t\('[\w.]+'\);/],
  ['reports/ReportsTab.tsx', '{title}', /const title = t\('reports\.title'\);/],
];

const { page } = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/reports.json'), 'utf8')) as { reports: { page: { title: string; titleOnly: string } } }).reports;

describe('STORY-096 tab titles', () => {
  it('STORY-096 every heading that is not one fixed line gives the tab a title of its own', () => {
    expect(titles.length).toBeGreaterThan(60);
    expect(titles.length, 'every one in the sources is looked at').toBe(files.reduce((n, f) => n + readFileSync(join(src, f), 'utf8').split('<PageTitle').length - 1, 0));
    const open = titles.filter((x) => !/\bdocTitle=/.test(x.attrs) && !fixed(inBraces(x.words)) && !LOOKED_AT.some(([f, w]) => f === x.f && w === x.words));
    expect(open.map((x) => `${x.f}: ${x.words}`)).toEqual([]);
    for (const [f, words, line] of LOOKED_AT) {
      const text = readFileSync(join(src, f), 'utf8'); expect(text, f).toMatch(line);
      // another `title` in the file would not be looked at
      if (words === '{title}') { expect(text.match(/\b(?:const|let|var) title\b/g), `${f}: one title only`).toHaveLength(1); expect(text, `${f}: and none from outside`).not.toMatch(/\(\{[^})]*\btitle\b|=> title\b|const \{[^}]*\btitle\b/); }
    }
  });
  it('STORY-096 that title is one fixed line too, or a page number', () => {
    const given = titles.flatMap((x) => { const m = /\bdocTitle=\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(x.attrs); return m ? [{ f: x.f, title: m[1]!.trim() }] : []; });
    expect(given.length).toBeGreaterThan(10);
    const open = given.filter((x) => !fixed(x.title) && !(x.f === 'reports/ReportPage.tsx' && x.title === 'title') && !(x.f === 'review/Frame.tsx' && x.title === 'p.title'));
    expect(open).toEqual([]);
    expect(page.title).not.toMatch(/\{\{(?!n\}\}|total\}\})/); expect(page.titleOnly).not.toMatch(/\{\{(?!n\}\})/);
    for (const f of ['review/CheckValue.tsx', 'review/UnreadableRow.tsx']) expect([...readFileSync(join(src, f), 'utf8').matchAll(/<ValueFrame[^>]*? title=\{([^}]*)\}/g)].map((m) => /^t\('[\w.]+'\)$/.test(m[1]!)), f).toEqual([true]);
  });
  it('STORY-096 only the heading and Home set the tab title', () => {
    const setters = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && /document\s*\.\s*title\s*=/.test(readFileSync(join(src, f), 'utf8'))).sort();
    expect(setters).toEqual(['Heading.tsx', 'HomeScreen.tsx', 'PublicPages.tsx']);
    // the other ways to do it: React puts a <title> element in the head
    const other = /<title\b|document\s*(?:\?\.)?\[\s*['"`]title|Object\.assign\(\s*document\b|createElement\(\s*PageTitle\b|querySelector(?:<[^>]*>)?\(\s*['"`](?:head )?title/;
    for (const f of readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((x) => /\.tsx?$/.test(x))) expect(other.test(readFileSync(join(src, f), 'utf8')), f).toBe(false);
  });
});
