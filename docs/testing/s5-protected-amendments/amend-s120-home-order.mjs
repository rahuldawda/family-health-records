#!/usr/bin/env node
// Amendment for STORY-120 (qa-lead, 23 Dec 2026): Home keeps its order and has no "Settings" and no "Sign out" in Standard. Goes with the PR that builds STORY-120; it fails without that code.
//   - STORY-093.home-slots (web, Android; PROTECTED, assertions change): the order is Show Doctor, emergency card, summary, Values to check, add a report; Home draws no button for Settings or Sign out.
//     On Android the wrapper of the results has its own test id, "home-results".
//   - Android flows (steps only, no assertion dropped): Settings is opened through More (new subflows/open-settings.yaml), "Sign out" is pressed on Settings, and Back from Settings goes to More, so
//     the flows that then expect Home tap the Home tab. Calm flows are not changed. UNRUN: no emulator in a cloud session.
//
//   node docs/testing/s5-protected-amendments/amend-s120-home-order.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s120-home-order.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const NEW_FILE = "e2e/mobile/subflows/open-settings.yaml";
const NEW_TEXT = "# Standard look: Home has no \"Settings\" button (STORY-120 AC2): it is More, then Settings. Ends on the Settings screen. Calm keeps \"Settings\" in its top bar and does not use this.\nappId: dev.fhr.app\n---\n- tapOn:\n    id: tab-more\n- tapOn:\n    id: more-settings\n- extendedWaitUntil:\n    visible:\n      id: settings-look\n    timeout: 30000\n";
// [file, old, new, times the old text must be there]
const edits = [
  [
    "e2e/mobile/STORY-001-lock-across-picker.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    1,
  ],
  [
    "e2e/mobile/STORY-025-timeline.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    1,
  ],
  [
    "e2e/mobile/STORY-051-locked-deeplink.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    1,
  ],
  [
    "e2e/mobile/STORY-068-font-scale-leave-page.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    1,
  ],
  [
    "e2e/mobile/STORY-068-font-scale-settings-member.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    1,
  ],
  [
    "e2e/mobile/STORY-068-font-scale-settings-owner.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    1,
  ],
  [
    "e2e/mobile/STORY-078-app-lock.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    2,
  ],
  [
    "e2e/mobile/STORY-078-lock-after-5-min.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    1,
  ],
  [
    "e2e/mobile/STORY-087-font-scale-export.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    1,
  ],
  [
    "e2e/mobile/STORY-090-disclaimer-onboarding.yaml",
    "- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n",
    "- runFlow: subflows/open-settings.yaml\n",
    1,
  ],
  [
    "e2e/mobile/STORY-001-lock-across-picker.yaml",
    "- tapOn:\n    id: settings-back\n- assertVisible:\n    id: home-title\n",
    "- tapOn:\n    id: settings-back\n# Back from Settings is More\n- tapOn:\n    id: tab-home\n- assertVisible:\n    id: home-title\n",
    1,
  ],
  [
    "e2e/mobile/STORY-051-locked-deeplink.yaml",
    "- tapOn:\n    id: settings-back\n- assertVisible:\n    id: home-title\n",
    "- tapOn:\n    id: settings-back\n# Back from Settings is More\n- tapOn:\n    id: tab-home\n- assertVisible:\n    id: home-title\n",
    1,
  ],
  [
    "e2e/mobile/STORY-078-lock-after-5-min.yaml",
    "- tapOn:\n    id: settings-back\n- assertVisible:\n    id: home-title\n",
    "- tapOn:\n    id: settings-back\n# Back from Settings is More\n- tapOn:\n    id: tab-home\n- assertVisible:\n    id: home-title\n",
    1,
  ],
  [
    "e2e/mobile/STORY-067-accept-invite.yaml",
    "- scrollUntilVisible:\n    element:\n      id: signout-button\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: signout-button\n",
    "- runFlow: subflows/open-settings.yaml\n- scrollUntilVisible:\n    element:\n      id: signout-button\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: signout-button\n",
    1,
  ],
  [
    "e2e/mobile/STORY-080-signout-wipe-a.yaml",
    "- scrollUntilVisible:\n    element:\n      id: signout-button\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: signout-button\n",
    "- runFlow: subflows/open-settings.yaml\n- scrollUntilVisible:\n    element:\n      id: signout-button\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: signout-button\n",
    1,
  ],
  [
    "e2e/mobile/STORY-080-signout-wipe-b.yaml",
    "- scrollUntilVisible:\n    element:\n      id: signout-button\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: signout-button\n",
    "- runFlow: subflows/open-settings.yaml\n- scrollUntilVisible:\n    element:\n      id: signout-button\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: signout-button\n",
    1,
  ],
  [
    "e2e/mobile/STORY-090-disclaimer-onboarding.yaml",
    "# Back from About is Settings; in the Standard look \"Sign out\" is on Home. Sign out at the end",
    "# Back from About is Settings, where \"Sign out\" is the last row (STORY-120 AC2). Sign out at the end",
    1,
  ],
  [
    "e2e/mobile/STORY-090-disclaimer-onboarding.yaml",
    "- tapOn:\n    id: settings-back\n- scrollUntilVisible:\n    element:\n      id: signout-button\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: signout-button\n",
    "- scrollUntilVisible:\n    element:\n      id: signout-button\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: signout-button\n",
    1,
  ],
  [
    "e2e/mobile/STORY-001-upload-stages.yaml",
    "      - scroll\n      - tapOn:\n          id: signout-button\n",
    "      - runFlow: subflows/open-settings.yaml\n      - scrollUntilVisible:\n          element:\n            id: signout-button\n          direction: DOWN\n          timeout: 20000\n      - tapOn:\n          id: signout-button\n",
    1,
  ],
  [
    "apps/web/test/STORY-093.home-slots.test.tsx",
    "  ['ShowDoctorSlot', 'show-doctor'], ['SummarySlot', 'summary'], ['ValuesToCheckSlot', 'values-to-check'], ['EmergencySlot', 'emergency'], ['AddReportFab', 'add-report'],\n",
    "  ['ShowDoctorSlot', 'show-doctor'], ['EmergencySlot', 'emergency'], ['SummarySlot', 'summary'], ['ValuesToCheckSlot', 'values-to-check'], ['AddReportFab', 'add-report'],\n",
    1,
  ],
  [
    "apps/web/test/STORY-093.home-slots.test.tsx",
    "Show Doctor, the values summary, \"Values to check\", the emergency card, the add-a-report button.",
    "Show Doctor, the emergency card, the values summary, \"Values to check\", the add-a-report button (STORY-120).",
    1,
  ],
  [
    "apps/web/test/STORY-093.home-slots.test.tsx",
    "describe('STORY-093 Home today: nothing visible changes', () => {\n",
    "describe('STORY-093 Home: the title and the page count, no Settings and no \"Sign out\" (STORY-120 AC2)', () => {\n",
    1,
  ],
  [
    "apps/web/test/STORY-093.home-slots.test.tsx",
    "  it('STORY-093 the Home smoke elements are all there and nothing new is on the page (the same four test ids)', async () => {\n    const { HomeScreen } = await import('../src/HomeScreen.tsx');\n    const html = render(<HomeScreen onSignOut={noop} onOpenSettings={noop} />);\n    const ids = [...html.matchAll(/data-testid=\"([^\"]+)\"/g)].map((m) => m[1]).sort();\n    expect(ids).toEqual(['home-pages', 'home-title', 'settings-open', 'signout-button']);\n  });\n",
    "  it('STORY-093 STORY-120 AC2 Home draws no \"Settings\" and no \"Sign out\", even when handed their handlers', async () => {\n    const { HomeScreen } = await import('../src/HomeScreen.tsx');\n    const Home = HomeScreen as unknown as (p: Record<string, unknown>) => React.ReactNode;\n    const html = render(<Home onSignOut={noop} onOpenSettings={noop} />);\n    const ids = [...html.matchAll(/data-testid=\"([^\"]+)\"/g)].map((m) => m[1]).sort();\n    expect(ids).toEqual(['home-pages', 'home-title']);\n  });\n",
    1,
  ],
  [
    "apps/web/test/STORY-093.home-slots.test.tsx",
    "a slot that draws something is shown in its place: Show Doctor, summary, Values to check, emergency card, add a report",
    "a slot that draws something is shown in its place: Show Doctor, emergency card, summary, Values to check, add a report",
    1,
  ],
  [
    "apps/mobile/test/STORY-093.home-slots.test.tsx",
    "  ['ShowDoctorSlot', 'show-doctor'], ['SummarySlot', 'summary'], ['ValuesToCheckSlot', 'values-to-check'], ['EmergencySlot', 'emergency'], ['AddReportFab', 'add-report'],\n",
    "  ['ShowDoctorSlot', 'show-doctor'], ['EmergencySlot', 'emergency'], ['SummarySlot', 'summary'], ['ValuesToCheckSlot', 'values-to-check'], ['AddReportFab', 'add-report'],\n",
    1,
  ],
  [
    "apps/mobile/test/STORY-093.home-slots.test.tsx",
    "Show Doctor, the values summary, \"Values to check\", the emergency card, the add-a-report button.",
    "Show Doctor, the emergency card, the values summary, \"Values to check\", the add-a-report button (STORY-120).",
    1,
  ],
  [
    "apps/mobile/test/STORY-093.home-slots.test.tsx",
    "describe('STORY-093 Home today: nothing visible changes', () => {\n",
    "describe('STORY-093 Home: the title and the page count, no Settings and no \"Sign out\" (STORY-120 AC2)', () => {\n",
    1,
  ],
  [
    "apps/mobile/test/STORY-093.home-slots.test.tsx",
    "  it('STORY-093 the Home smoke elements are all there and nothing new is on the page (the same four test ids (testID))', async () => {\n    const { HomeScreen } = await import('../src/HomeScreen.tsx');\n    const html = render(<HomeScreen onSignOut={noop} onOpenSettings={noop} />);\n    const ids = [...html.matchAll(/data-testid=\"([^\"]+)\"/g)].map((m) => m[1]).sort();\n    expect(ids).toEqual(['home-pages', 'home-title', 'settings-open', 'signout-button']);\n  });\n",
    "  it('STORY-093 STORY-120 AC2 Home draws no \"Settings\" and no \"Sign out\", even when handed their handlers', async () => {\n    const { HomeScreen } = await import('../src/HomeScreen.tsx');\n    const Home = HomeScreen as unknown as (p: Record<string, unknown>) => React.ReactNode;\n    const html = render(<Home onSignOut={noop} onOpenSettings={noop} />);\n    const ids = [...html.matchAll(/data-testid=\"([^\"]+)\"/g)].map((m) => m[1]).sort();\n    expect(ids).toEqual(['home-pages', 'home-results', 'home-title']);\n  });\n",
    1,
  ],
  [
    "apps/mobile/test/STORY-093.home-slots.test.tsx",
    "a slot that draws something is shown in its place: Show Doctor, summary, Values to check, emergency card, add a report",
    "a slot that draws something is shown in its place: Show Doctor, emergency card, summary, Values to check, add a report",
    1,
  ],
];

const texts = new Map();
let bad = false;
if (existsSync(resolve(root, NEW_FILE))) { process.stderr.write(`${NEW_FILE} is already there\n`); bad = true; }
for (const [file, from, to, times] of edits) {
  const src = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const n = src.split(from).length - 1;
  if (n !== times) { process.stderr.write(`${file}: expected the old text ${times} time(s), found ${n}: ${from.split('\n')[0]}\n`); bad = true; continue; }
  texts.set(file, src.split(from).join(to));
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found the expected number of times in ${texts.size} files\n`); process.exit(0); }
writeFileSync(resolve(root, NEW_FILE), NEW_TEXT);
for (const [file, src] of texts) { writeFileSync(resolve(root, file), src); process.stdout.write(`amended ${file}\n`); }
