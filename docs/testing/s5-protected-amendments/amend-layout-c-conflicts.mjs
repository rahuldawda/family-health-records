#!/usr/bin/env node
// Amendment for two conflicts between older acceptance assertions and later approved decisions on feat/layout-c-2 (qa-lead ruling, 24 Dec 2026). CHANGED ASSERTIONS.
// 1. Web STORY-105 AC1: STORY-120 AC2 (later, approved) makes "Sign out" the last row of Settings; STORY-105 AC1 said a text button under the group. The test now pins: exactly once, a real button that is
//    not taken out of the Tab order, the last row of the group, with no chevron. Android is unchanged (it keeps a text button, which its tests of both stories accept).
// 2. Android STORY-088 AC14: the Family actions that became rows are the Calm list row (size.rowCalm, 80), never under the Calm minimum of 64; "Add" is still a 64 button.
//
//   node docs/testing/s5-protected-amendments/amend-layout-c-conflicts.mjs --check
//   node docs/testing/s5-protected-amendments/amend-layout-c-conflicts.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const WEB = 'apps/web/test/STORY-105.settings-groups.test.tsx';
const MOBILE = 'apps/mobile/test/STORY-088.calm-family-pages.test.tsx';
const edits = [
  [WEB, "  it.each([['owner', false, ['settings-look', 'settings-your-privacy', 'settings-about']], ['caregiver, member or viewer', true, ['settings-look', 'settings-your-privacy', 'settings-leave', 'settings-about']]] as const)(",
    "  it.each([['owner', false, ['settings-look', 'settings-your-privacy', 'settings-about', 'signout-button']], ['caregiver, member or viewer', true, ['settings-look', 'settings-your-privacy', 'settings-leave', 'settings-about', 'signout-button']]] as const)("],
  [WEB, "      // a chevron on each row, hidden from screen readers\n", "      // a chevron on each row that opens a page (\"Sign out\" opens none), hidden from screen readers\n"],
  [WEB, "toHaveLength(want.length);\n", "toHaveLength(want.length - 1);\n"],
  [WEB, `  it('STORY-105 AC1 "Sign out" is a text button under the group, not a row', () => {
    const html = render(<SettingsScreen onSignOut={noop} />);
    expect(rowsIn(html)).not.toContain('signout-button');
    expect(byId(html, 'signout-button')!.attrs['class']!.split(' ')).toContain('btn-text');
  });`, `  it('STORY-105 AC1 STORY-120 AC2 "Sign out" is there once, a button the keyboard reaches, the last row of the group', () => {
    const html = render(<SettingsScreen onSignOut={noop} />);
    expect(all(html, (e) => e.attrs['data-testid'] === 'signout-button')).toHaveLength(1);
    expect(rowsIn(html).at(-1)).toBe('signout-button');
    const out = byId(html, 'signout-button')!;
    expect(out.tag).toBe('button');
    expect(out.attrs['tabindex']).toBeUndefined();
    expect(out.attrs['disabled']).toBeUndefined();
    expect(all(out, (e) => (e.attrs['class'] ?? '').split(' ').includes('row-chevron'))).toEqual([]);
  });`],

  [MOBILE, "import { createI18n } from '@fhr/i18n';\n", "import { createI18n } from '@fhr/i18n';\nimport { size } from '@fhr/ui';\n"],
  [MOBILE, "name 26, age and chips 20, buttons 64', () => {", "name 26, age and chips 20, action rows 80, Add button 64', () => {"],
  [MOBILE, "    for (const id of ['family-invite', 'family-roles', 'family-requests', 'family-add']) expect(by(html, id)?.props.style.minHeight, id).toBe(64);\n",
    `    for (const id of ['family-invite', 'family-roles', 'family-requests']) {
      expect(by(html, id)?.props.style.minHeight, id).toBeGreaterThanOrEqual(size.targetCalm);
      expect(by(html, id)?.props.style.minHeight, id).toBe(size.rowCalm);
    }
    expect(by(html, 'family-add')?.props.style.minHeight).toBe(size.targetCalm);
`],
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
