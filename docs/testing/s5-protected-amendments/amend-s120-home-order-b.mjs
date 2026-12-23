#!/usr/bin/env node
// Second amendment for STORY-120 (developer, 23 Dec 2026; needs qa-lead approval: one assertion changes). Apply AFTER amend-s120-home-order.mjs, which adds subflows/open-settings.yaml.
//   - STORY-072.calm-mode-toggle (Android; PROTECTED, one assertion changes): "Settings" in Standard is under More, not on Home (AC2). Still two taps to "How the app looks" from the More page.
//   - STORY-087-export, STORY-088-delete-account (Android flows, steps only): Settings is opened through More.
//   - STORY-028-health-summary-calm (Android flow, one scroll direction): the emergency card is now above the summary (AC1), so after the summary it is searched for upwards. UNRUN: no emulator in a cloud session.
//
//   node docs/testing/s5-protected-amendments/amend-s120-home-order-b.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s120-home-order-b.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const OPEN = "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n";
const TEST = 'apps/mobile/test/STORY-072.calm-mode-toggle.test.tsx';
// [file, old, new, times the old text must be there]
const edits = [
  [TEST,
    "  it('STORY-072 AC5 Home has a Settings button with the word \"Settings\" (tap 1) and Settings has the row (tap 2): two taps from Home', () => {\n    const home = render(<HomeScreen onOpenSettings={noop} />);\n    expect(text(byId(home, 'settings-open'))).toMatch(/Settings/);\n",
    "  it('STORY-072 AC5 STORY-120 AC2 More has a row with the word \"Settings\" and Settings has the row \"How the app looks\"; Standard Home has no Settings button', () => {\n    const more = render(<MoreScreen onFamily={noop} onActivity={noop} onSettings={noop} />);\n    expect(text(byId(more, 'more-settings'))).toMatch(/Settings/);\n    expect(byId(render(<HomeScreen />), 'settings-open')).toBeNull();\n",
    1],
  ['e2e/mobile/STORY-087-export.yaml', OPEN, "- runFlow: subflows/open-settings.yaml\n", 1],
  ['e2e/mobile/STORY-088-delete-account.yaml', OPEN, "- runFlow: subflows/open-settings.yaml\n", 1],
  ['e2e/mobile/STORY-028-health-summary-calm.yaml',
    "      id: home-emergency\n    direction: DOWN\n",
    "      id: home-emergency\n    direction: UP\n",
    1],
];

const texts = new Map();
let bad = false;
if (!existsSync(resolve(root, 'e2e/mobile/subflows/open-settings.yaml')) && !check) { process.stderr.write('apply amend-s120-home-order.mjs first\n'); bad = true; }
for (const [file, from, to, times] of edits) {
  const src = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = src.split(from).length - 1;
  if (n !== times) { process.stderr.write(`${file}: expected the old text ${times} time(s), found ${n}: ${from.split('\n')[0]}\n`); bad = true; continue; }
  texts.set(file, src.split(from).join(to));
}
// the test's import of the screen it now renders, after the one of Settings
const src = texts.get(TEST);
if (src) {
  const line = /^.*\bSettingsScreen\b.*(?:await import|from) *\(?'\.\.\/src\/SettingsScreen\.tsx'.*\n/m.exec(src);
  if (!line) { process.stderr.write(`${TEST}: the import of SettingsScreen was not found\n`); bad = true; }
  else texts.set(TEST, src.replace(line[0], `${line[0]}${line[0].split('SettingsScreen').join('MoreScreen')}`));
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found the expected number of times in ${texts.size} files\n`); process.exit(0); }
for (const [file, out] of texts) { writeFileSync(resolve(root, file), out); process.stdout.write(`amended ${file}\n`); }
