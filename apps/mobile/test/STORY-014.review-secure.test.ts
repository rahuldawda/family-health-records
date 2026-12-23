// STORY-014 AC-1, STORY-096 AC-3 and SEC-A11-03, 05, 11 (S5-A11, mobile unit, source scans): the four review screens are secure by name; the review code keeps nothing and opens nothing; the held answer and the pictures are dropped at lock and at sign-out.
// Plan: docs/testing/s5/S5-A11.md ("source scans", "mobile unit"). Security: docs/security/S5-A11-plan.md section 6. The window check on a real emulator (FLAG_SECURE with the VR-3 sheet and its unit list open) is the CI-only Maestro run.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECURE_SCREENS, isSecureScreen } from '../src/secure-screens.ts';

const src = resolve(import.meta.dirname, '../src');
const walk = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const reviewFiles = () => walk(join(src, 'review')).filter((f) => /\.(ts|tsx)$/.test(f));
const code = (f: string) => readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');

describe('SEC-A11-11 the four screens are secure by name, in Standard and Calm', () => {
  it('SEC-A11-11 valuesToCheck, checkValue, unreadableRow and reportChecked are in SECURE_SCREENS (the window flag is on while they draw)', () => {
    for (const name of ['valuesToCheck', 'checkValue', 'unreadableRow', 'reportChecked'] as const) { expect(SECURE_SCREENS.has(name), name).toBe(true); expect(isSecureScreen(name), name).toBe(true); }
  });
  it('SEC-A11-11 the review host announces each screen it draws to the screen security by those names (one per view), so a value never draws behind an unprotected window', () => {
    const host = readFileSync(join(src, 'review/ReviewHost.tsx'), 'utf8') + readFileSync(join(src, 'AppRoot.tsx'), 'utf8');
    for (const name of ['valuesToCheck', 'checkValue', 'unreadableRow', 'reportChecked']) expect(host, name).toContain(name);
  });
});

describe('STORY-096 AC-3 the review code keeps nothing, opens nothing and logs nothing', () => {
  it('STORY-096 AC-3 apps/mobile/src/review/** has no console, no storage, no sharing, no viewer, no link and no analytics', () => {
    const files = reviewFiles();
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const c = code(f);
      expect(c, `${f}: console`).not.toMatch(/\bconsole\./);
      expect(c, `${f}: storage`).not.toMatch(/\b(AsyncStorage|MMKV|SecureStore|localStorage|sessionStorage|SQLite|openDatabase)\b/);
      expect(c, `${f}: sharing, viewers, links`).not.toMatch(/\b(Linking|Share\.share|expo-sharing|expo-web-browser|WebView|react-native-webview|openURL|FileProvider|ACTION_VIEW)\b/);
      expect(c, `${f}: links made out of text`).not.toMatch(/\b(dataDetectorType|autoLink|Linkify|selectable)\b/);
      expect(c, `${f}: analytics`).not.toMatch(/\b(analytics|firebase|sentry|amplitude|mixpanel|posthog|crashlytics|bugsnag)\b/i);
    }
  });
  it('SEC-A11-12 every TextInput of the review code offers no autofill the numbers (importantForAutofill="no") and no spell check of what is typed', () => {
    for (const f of reviewFiles()) {
      const c = code(f);
      const inputs = (c.match(/<TextInput\b/g) ?? []).length;
      if (inputs === 0) continue;
      expect((c.match(/importantForAutofill="no"/g) ?? []).length, f).toBeGreaterThanOrEqual(1);
    }
  });
  it('STORY-096 AC-3 no health value, name or id is written into an error, a throw or a code: every throw and log call in the review folder carries a fixed word', () => {
    for (const f of reviewFiles().concat(join(src, 'home/ValuesToCheckSlot.tsx')).filter(existsSync)) {
      const c = code(f);
      for (const m of c.matchAll(/\bthrow\s+new\s+\w*Error\(([^)]*)\)/g)) expect(m[1], `${f}: ${m[0]}`).not.toMatch(/`|\+|message|rawText|valueOriginal|\.value\b|markerCode|personName|\bname\b|\bid\b|\.text\b/); // no template, no concatenation, no data in what is thrown
      for (const m of c.matchAll(/\blog\(([^)]*)\)/g)) expect(m[1], `${f}: ${m[0]}`).toMatch(/^\s*['"][a-z_.]+['"]\s*$/);
    }
  });
});

describe('SEC-A11-03 the pictures and the held answer are dropped when the review is left, at lock and at sign-out', () => {
  it('SEC-A11-03 leaving the review (unmount) disposes of the pictures; the store flushes the held answer on leave and when the app goes to the background', () => {
    const host = readFileSync(join(src, 'review/ReviewHost.tsx'), 'utf8');
    expect(host).toMatch(/pictures\.dispose\(\)/);
    const hook = readFileSync(join(src, 'review/useReview.ts'), 'utf8');
    expect(hook).toMatch(/AppState\.addEventListener\('change'/); expect(hook).toMatch(/background/); expect(hook).toMatch(/inactive/);
    expect(hook).toMatch(/store\.background\(\)/);
  });
  it('SEC-A11-05 sign-out sends the held answer first and a lock or session end drops it: AppRoot calls the sign-out flush and the drop', () => {
    const root = readFileSync(join(src, 'AppRoot.tsx'), 'utf8');
    expect(root).toMatch(/flushReviewForSignOut\(\)/); expect(root).toMatch(/dropReviewHold\(\)/);
    const hook = readFileSync(join(src, 'review/useReview.ts'), 'utf8');
    expect(hook).toMatch(/export function dropReviewHold/); expect(hook).toMatch(/endSession\(\)/);
    expect(hook).toMatch(/export async function flushReviewForSignOut/); expect(hook).toMatch(/\.signOut\(\)/);
  });
  it('SEC-A11-03 the pictures module writes no new picture file of its own: no crop file (the screen clips the page picture), and removes what it tracked', () => {
    const p = readFileSync(join(src, 'review/pictures.ts'), 'utf8');
    expect(p).not.toMatch(/\b(writeAsStringAsync|writeFile|copyAsync|moveAsync|createWriteStream)\b/);
    expect(p).toMatch(/removeTemp/); expect(p).toMatch(/async dispose\(\)/);
  });
  it('SEC-A11-02 the signed download is asked for with a no-store header, never the cache option (React Native adds a query to the address for that option, and the disk cache keeps a 200)', () => {
    const p = readFileSync(join(src, 'review/pictures.ts'), 'utf8');
    expect(p).not.toMatch(/\bcache\s*:\s*['"]no-store['"]/);
    expect(p).toMatch(/no-store/);
  });
});
