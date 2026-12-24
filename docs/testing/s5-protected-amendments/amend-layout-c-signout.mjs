#!/usr/bin/env node
// Correction of amend-layout-c-conflicts.mjs (applied in 0367161b) for "Sign out" on the web. CHANGED ASSERTIONS, qa-lead ruling of 24 Dec 2026, on the design's ruling (docs/design/web/layout-c.md 5.4):
// "Sign out" is a text button under the Settings group, not a row, as on Android. STORY-120 AC2 fixes the place only: it is the last thing before "Back".
// 1. STORY-105 (web) goes back to what it asserted before 0367161b. 2. STORY-120 (web) AC2 now pins: there once, a button left in the Tab order, after the list and not in it, directly before Back.
// Android tests are not touched. The STORY-088 part of the first script stands.
//
//   node docs/testing/s5-protected-amendments/amend-layout-c-signout.mjs --check
//   node docs/testing/s5-protected-amendments/amend-layout-c-signout.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const S105 = 'apps/web/test/STORY-105.settings-groups.test.tsx';
const S120 = 'apps/web/test/STORY-120.home-order.test.tsx';
const edits = [
  [S105, "  it.each([['owner', false, ['settings-look', 'settings-your-privacy', 'settings-about', 'signout-button']], ['caregiver, member or viewer', true, ['settings-look', 'settings-your-privacy', 'settings-leave', 'settings-about', 'signout-button']]] as const)(",
    "  it.each([['owner', false, ['settings-look', 'settings-your-privacy', 'settings-about']], ['caregiver, member or viewer', true, ['settings-look', 'settings-your-privacy', 'settings-leave', 'settings-about']]] as const)("],
  [S105, "      // a chevron on each row that opens a page (\"Sign out\" opens none), hidden from screen readers\n", "      // a chevron on each row, hidden from screen readers\n"],
  [S105, "toHaveLength(want.length - 1);\n", "toHaveLength(want.length);\n"],
  [S105, `  it('STORY-105 AC1 STORY-120 AC2 "Sign out" is there once, a button the keyboard reaches, the last row of the group', () => {
    const html = render(<SettingsScreen onSignOut={noop} />);
    expect(all(html, (e) => e.attrs['data-testid'] === 'signout-button')).toHaveLength(1);
    expect(rowsIn(html).at(-1)).toBe('signout-button');
    const out = byId(html, 'signout-button')!;
    expect(out.tag).toBe('button');
    expect(out.attrs['tabindex']).toBeUndefined();
    expect(out.attrs['disabled']).toBeUndefined();
    expect(all(out, (e) => (e.attrs['class'] ?? '').split(' ').includes('row-chevron'))).toEqual([]);
  });`, `  it('STORY-105 AC1 "Sign out" is a text button under the group, not a row', () => {
    const html = render(<SettingsScreen onSignOut={noop} />);
    expect(rowsIn(html)).not.toContain('signout-button');
    expect(byId(html, 'signout-button')!.attrs['class']!.split(' ')).toContain('btn-text');
  });`],

  [S120, `'STORY-120 AC2 Sign out is the last row of Settings (%s, may leave: %s)', (uiMode, showLeave) => {
    const list = render(<SettingsScreen uiMode={uiMode} showLeave={showLeave} onSignOut={noop} />).split('</ul>')[0]!;
    expect(ids(list).at(-1)).toBe('signout-button');
  });`, `'STORY-120 AC2 Sign out is there once, under the group of Settings rows and last before Back (%s, may leave: %s)', (uiMode, showLeave) => {
    const html = render(<SettingsScreen uiMode={uiMode} showLeave={showLeave} onSignOut={noop} />);
    const [list, after] = html.split('</ul>');
    expect(ids(html).filter((id) => id === 'signout-button')).toHaveLength(1);
    expect(ids(list!)).not.toContain('signout-button');
    expect(ids(after!)).toEqual(['signout-button', 'settings-back']);
    const button = /<button[^>]*data-testid="signout-button"[^>]*>/.exec(html)?.[0];
    expect(button).toBeDefined();
    expect(button).not.toMatch(/tabindex|disabled/);
  });`],
];

const texts = new Map();
let failed = false;
for (const [file, old, next] of edits) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = text.split(old).length - 1;
  texts.set(file, n === 1 ? text.replace(old, () => next) : text);
  if (n !== 1) { process.stderr.write(`${file}: an old text occurs ${n} times, not once: ${JSON.stringify(old.slice(0, 60))}\n`); failed = true; }
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text] of texts) {
  if (!check) writeFileSync(resolve(root, file), text);
  process.stdout.write(`${check ? 'ok' : 'amended'}: ${file}\n`);
}
if (check) process.stdout.write('nothing was changed\n');
