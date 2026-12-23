// STORY-111: docs/INSTALL_GUIDE.md is complete, safe and easy to follow (AC1 to AC9). It reads files only.
// RELEASE ONLY (FHR_RELEASE_GATES=1, as in STORY-091.release-texts.test.ts): no placeholder, a name that equals the app's, at least one picture, and no
// words of a feature that is not built. A pull request shows those tests as skipped, because the name (OD-022) and the pictures come last.
//
// SOURCES for what the guide says about Android and Google. "Read" = the page itself, on 23 Dec 2026. "Search" = an official page that this cloud session
// could not open (blocked host); only a web search's summary of it was seen on 23 Dec 2026, so open the page once before the release.
// - Android blocks apps from outside Google Play until the person allows it; from Android 8 (API 26) this is per source, on "Install unknown apps"; on
//   7.1.1 and older it is "Unknown sources" in Settings > Security. The person can change it at any time. Read:
//   https://developer.android.com/distribute/marketing-tools/alternative-distribution and https://developer.android.com/studio/publish
// - Switching it off: Settings, Apps, Special app access, Install unknown apps, the browser, switch off. These are the words on a Pixel phone. Search:
//   https://support.google.com/pixelphone/answer/7391672
// - Play Protect may offer to scan an app that did not come from Google Play and that it has not seen before. Search:
//   https://support.google.com/android/answer/2812853 . It blocks sideloaded apps that ask for sensitive permissions such as SMS. Search:
//   https://developers.google.com/android/play-protect/warning-dev-guidance . This app asks for none of them (apps/mobile/app.config.ts).
// - An update installs over the old version when the application ID and the signing certificate are the same, and the version code is not lower. Read:
//   https://developer.android.com/build/configure-app-module , https://developer.android.com/studio/publish/app-signing ,
//   https://developer.android.com/studio/publish/versioning
// - Uninstalling removes the app's own files on the phone. Read: https://developer.android.com/training/data-storage/app-specific
// - Developer verification: from 30 Sep 2026 in Brazil, Indonesia, Singapore and Thailand, for apps from the listed stores only; an app installed directly
//   is not affected yet; "globally for all apps on certified Android devices in 2027", no date for India given. After that, an app of an unverified developer
//   needs the "advanced flow" with a 24-hour wait, for updates too, and parts 2 and 5 of the guide would be wrong. Read:
//   https://developer.android.com/developer-verification , .../developer-verification/guides , .../developer-verification/guides/faq
// - Android 7: minSdk 24 in react-native 0.88.2 (gradle/libs.versions.toml), which this app does not override. Not read from a built APK.
//
// UNVERIFIED until someone follows the guide on a family phone (G22, by hand): the order and words of the phone's own screens, on each make of phone; that
// the phone leads to the permission page; whether the browser or Play Protect warns about the file; what the download page looks like on a phone; that
// WhatsApp opens the invite in the browser and Google sign-in works there; that an update keeps the sign-in and the data; what cures "App not installed".
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const guideFile = join(root, 'docs/INSTALL_GUIDE.md');
const RELEASES = 'https://github.com/rahuldawda/family-health-records/releases/latest';
const releaseOnly = it.runIf(process.env.FHR_RELEASE_GATES === '1');

const PARTS = ['1. What you need', '2. Download and install', '3. Join your family', '4. If something does not work', '5. Update later', '6. Where to ask for help'];
/** The phone's own words, from the sources above. */
const PHONE_WORDS = new Set(['Apps', 'Special app access', 'Install unknown apps', 'Unknown sources', 'App not installed']);
/** Words of the update check, which is not built yet (STORY-089 AC3). A release needs them in the app's text catalogue. */
const NOT_BUILT_YET = new Set(['Update available', 'Download']);
/** A numbered step holds exactly one of these at the start of a sentence, or after "and" or "then". */
const ACTIONS = /^(open|tap|press|turn|go|wait|check|read|tick|choose|answer|install|download|copy|paste|type|scroll|close|remove|delete|send|find|look|search|allow|let|enter|swipe|sign|connect|restart|switch)\b/i;

export const withoutComments = (md: string): string => md.replace(/<!--[\s\S]*?-->/g, '');
export const placeholders = (md: string): string[] => md.match(/\[(?:TO ADD|OPEN)[^\]]*\]|\b(?:TODO|TBD|FIXME)\b/g) ?? [];
export const plain = (s: string): string => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[`*]/g, '').trim();
export const steps = (md: string): string[] => [...md.matchAll(/^\d+\. (.+)$/gm)].map((m) => plain(m[1]!));
export const wordCount = (s: string): number => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
export const actionCount = (step: string): number =>
  step.replace(/"[^"]*"/g, 'it').split(/[.;!?]\s+|,?\s+(?:and then|and|then)\s+/i).filter((s) => ACTIONS.test(s.trim().replace(/^(and|then)\s+/i, ''))).length;
export const urls = (md: string): string[] => md.match(/\bhttps?:\/\/[^\s)>\]"]+/g) ?? [];
export const quoted = (md: string): string[] => [...md.matchAll(/"([^"\n]+)"/g)].map((m) => m[1]!.replace(/[.,]$/, ''));
/** Sentences that tell the reader to switch a protection of the phone off. "Do not ..." is the opposite and is fine. */
export const unsafeAdvice = (md: string): string[] =>
  md.replace(/\s+/g, ' ').split(/(?<=[.!?])\s/).filter((s) => /\b(turn|switch)(ing)? off\b[^.]*\bprotect|\bdisabl[ei]/i.test(s) && !/\bdo not\b/i.test(s));
export function pictures(md: string): Array<{ alt: string; src: string }> {
  return [...md.matchAll(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)].map((m) => ({ alt: m[1]!.trim(), src: m[2]! }));
}
/** What is wrong with the pictures: a file that is not in the repository, or no alternative text. */
export function pictureFaults(md: string, exists: (src: string) => boolean): string[] {
  const html = (md.match(/<img\b/gi) ?? []).map(() => 'an <img> tag: write ![what it shows](file) instead');
  return [...html, ...pictures(md).flatMap((p) => [...(p.alt.length < 10 ? [`${p.src}: no useful alternative text`] : []), ...(/^\w+:/.test(p.src) || !exists(p.src) ? [`${p.src}: not a file in the repository`] : [])])];
}
export function section(md: string, title: string): string {
  const start = md.indexOf(`\n## ${title}\n`);
  if (start < 0) return '';
  const end = md.indexOf('\n## ', start + 4);
  return md.slice(start, end < 0 ? undefined : end);
}
export const appNameInGuide = (md: string): string | undefined => md.match(/^The app is called (.+)\.$/m)?.[1];

function catalogueTexts(): Set<string> {
  const out = new Set<string>();
  const add = (v: unknown): void => { if (typeof v === 'string') out.add(v.replace(/\.$/, '')); else if (v && typeof v === 'object') Object.values(v).forEach(add); };
  const dir = join(root, 'packages/i18n/locales/en');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) add(JSON.parse(readFileSync(join(dir, f), 'utf8')));
  return out;
}
const guide = (): string => {
  expect(existsSync(guideFile), 'docs/INSTALL_GUIDE.md must exist').toBe(true);
  return withoutComments(readFileSync(guideFile, 'utf8'));
};
/** The text of one part on one line, so that a line break in a sentence does not matter. */
const part = (n: number): string => section(guide(), PARTS[n - 1]!).replace(/\s+/g, ' ');

describe('STORY-111 install guide', () => {
  it('STORY-111 AC-1 the guide has the six parts, in order', () => {
    expect([...guide().matchAll(/^## (.+)$/gm)].map((m) => m[1])).toEqual(PARTS);
    for (let n = 1; n <= PARTS.length; n++) expect(part(n).length, PARTS[n - 1]).toBeGreaterThan(100);
  });

  it('STORY-111 AC-2 the only download link is the GitHub Releases page, and the guide says to use only that link', () => {
    expect(urls(section(guide(), PARTS[1]!))).toEqual([RELEASES]);
    expect(part(2)).toContain('Use only this link.');
    const all = urls(guide());
    expect(all.filter((u) => !u.startsWith('https://')), 'links that are not https').toEqual([]);
    expect(all.filter((u) => u !== RELEASES && /github|\.apk/i.test(u)), 'another download link').toEqual([]);
  });

  it('STORY-111 AC-3 the guide explains the permission: asked once for each browser, what to turn on, and how to turn it off again', () => {
    expect(part(2)).toMatch(/Android asks once for each browser/);
    const [install, off] = section(guide(), PARTS[1]!).split('\n### Switch the permission off again\n');
    expect(off, 'the part "Switch the permission off again"').toBeDefined();
    expect(steps(install!)).toContain('Turn on the switch that lets your browser install apps.');
    expect(steps(off!).at(-1)).toBe('Turn off the switch.');
  });

  it('STORY-111 AC-4 joining needs an invite that works once and for 7 days, and the person\'s own Google account', () => {
    expect(part(1)).toMatch(/An invite from your family/);
    expect(part(3)).toMatch(/works once, and only for 7 days/);
    expect(steps(section(guide(), PARTS[2]!))).toContain('Choose your own Google account.');
  });

  it('STORY-111 AC-5 updating: "Update available" appears in the app, the person stays signed in, the data stays, do not uninstall first', () => {
    expect(part(5)).toMatch(/"Update available" appears in the app/);
    expect(part(5)).toMatch(/You stay signed in, and your data stays\./);
    expect(part(5)).toMatch(/Do not uninstall the app first\./);
  });

  it('STORY-111 AC-6 there is no iPhone app yet, and the web address is given (or marked as still to add)', () => {
    expect(part(1)).toMatch(/there is no iPhone app yet\. Use the app in your web browser: (https:\/\/[^\s]+|\[TO ADD BEFORE RELEASE: web address\])\./);
  });

  it('STORY-111 AC-8 every picture is a file in the repository and has alternative text', () => {
    const inRepo = (src: string): boolean => { const f = resolve(dirname(guideFile), src); return f.startsWith(root) && existsSync(f) && statSync(f).size > 0; };
    expect(pictureFaults(guide(), inRepo)).toEqual([]);
    expect(guide(), 'a step must work without its picture').not.toMatch(/\b(see|as in|look at) the picture|(picture|image) (above|below)/i);
  });

  it('STORY-111 AC-9 every numbered step holds one action and at most 25 words', () => {
    const all = steps(guide());
    expect(all.length).toBeGreaterThan(20);
    expect(all.filter((s) => wordCount(s) > 25), 'steps over 25 words').toEqual([]);
    expect(all.filter((s) => actionCount(s) !== 1), 'steps without exactly one action').toEqual([]);
  });

  it('STORY-111 edge cases: each install problem has one action, and nobody is told to switch protection off', () => {
    const help = section(guide(), PARTS[3]!);
    for (const problem of ['"App not installed"', 'is blocked', 'not enough space']) {
      const lines = help.split('\n').filter((l) => l.startsWith('**') && l.includes(problem));
      expect(lines, problem).toHaveLength(1);
      expect(actionCount(lines[0]!.replace(/^\*\*[^*]+\*\*/, '').replace('Stop, and ask', 'Send')), problem).toBe(1);
    }
    expect(part(4)).toContain('Do not turn off the protection of your phone.');
    expect(unsafeAdvice(guide())).toEqual([]);
    expect(part(1)).toMatch(/internet connection\. You need it to download the app, to join and to save reports\./);
    expect(guide()).toMatch(/Your phone may use other words than this guide\./);
  });

  it('STORY-111 every word the guide quotes is in the app\'s text catalogue, on the phone\'s list, or known as not built yet', () => {
    const app = catalogueTexts();
    const words = quoted(guide());
    expect(words.length).toBeGreaterThan(15);
    expect(words.filter((w) => !app.has(w) && !PHONE_WORDS.has(w) && !NOT_BUILT_YET.has(w))).toEqual([]);
  });

  it('STORY-111 every placeholder has the one marked form, so the release check finds it', () => {
    expect(placeholders(guide()).filter((p) => !/^\[TO ADD BEFORE RELEASE: (app name|web address|pictures)\]$/.test(p))).toEqual([]);
    expect(appNameInGuide(guide()), 'the line "The app is called ... ."').toBeDefined();
  });

  it('STORY-111 self-test: the checks report the faults they are for', () => {
    expect(placeholders('The app is called [TO ADD BEFORE RELEASE: app name]. TODO [OPEN: x] [link](https://x.example)')).toEqual(['[TO ADD BEFORE RELEASE: app name]', 'TODO', '[OPEN: x]']);
    expect(placeholders(withoutComments('<!-- "[TO ADD BEFORE RELEASE: x]" -->\nDone.'))).toEqual([]);
    expect(actionCount('Open the file and press "Install".')).toBe(2);
    expect(actionCount('Tap the link. Then choose your account.')).toBe(2);
    expect(actionCount('Turn it on, then go back.')).toBe(2);
    expect(actionCount('Press "Open and close".')).toBe(1);
    expect(actionCount('The file is on your phone.')).toBe(0);
    expect(wordCount('Open the `.apk` file - now.')).toBe(5);
    expect(steps('1. Open the [page](https://x.example).\n   More.\n2. Wait.\n')).toEqual(['Open the page.', 'Wait.']);
    expect(quoted('Press "Join". It says "Hello.".')).toEqual(['Join', 'Hello']);
    expect(pictureFaults('![The Join button on a phone](a.png)', () => true)).toEqual([]);
    expect(pictureFaults('![](a.png)', () => true)).toHaveLength(1);
    expect(pictureFaults('![The Join button on a phone](b.png)', () => false)).toHaveLength(1);
    expect(pictureFaults('![The Join button on a phone](https://x.example/b.png)', () => true)).toHaveLength(1);
    expect(pictureFaults('<img src="a.png">', () => true)).toHaveLength(1);
    expect(unsafeAdvice('Switch off Play Protect. Do not turn off the protection.')).toEqual(['Switch off Play Protect.']);
    expect(appNameInGuide('x\nThe app is called Example Name.\ny')).toBe('Example Name');
  });
});

describe('STORY-111 AC-7 release gate (only with FHR_RELEASE_GATES=1; skipped in a pull request)', () => {
  releaseOnly('STORY-111 AC-7 [release only] the guide has no placeholder left', () => {
    expect(placeholders(guide())).toEqual([]);
  });

  releaseOnly('STORY-111 AC-7 [release only] the app name in the guide equals the name in apps/mobile/app.config.ts', () => {
    const names = [...readFileSync(join(root, 'apps/mobile/app.config.ts'), 'utf8').matchAll(/^ {2}name: '([^']+)',$/gm)].map((m) => m[1]);
    expect(names, 'one name in app.config.ts').toHaveLength(1);
    expect(appNameInGuide(guide())).toBe(names[0]);
  });

  releaseOnly('STORY-111 AC-7, AC-8 [release only] the guide has at least one picture (ADR-009, "with screenshots")', () => {
    expect(pictures(guide()).length).toBeGreaterThan(0);
  });

  releaseOnly('STORY-111 AC-5, AC-7 [release only] the words of the update check are in the app (STORY-089 AC3)', () => {
    const app = [...catalogueTexts()];
    expect([...NOT_BUILT_YET].filter((w) => !app.some((t) => t === w || t.startsWith(`${w}:`)))).toEqual([]);
  });
});
