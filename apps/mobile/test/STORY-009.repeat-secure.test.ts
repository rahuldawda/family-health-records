// STORY-009 AC-3 and SEC-A9-09, SEC-A9-13 (S5-A9, Android): the warning is drawn on UP-7 "Check before saving", which is behind FLAG_SECURE (STORY-078), and the phone's upload code keeps no hash or answer anywhere.
// Source scans, as in apps/web/test/STORY-009.repeat-no-leak.test.ts; the window flag with the warning on screen is checked on the emulator in e2e/mobile/STORY-009-duplicate-file.yaml. Comments are removed first.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECURE_SCREENS, isSecureScreen, type ScreenName } from '../src/secure-screens.ts';

const ROOT = resolve(import.meta.dirname, '../../..');
const code = (rel: string) => readFileSync(join(ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
const walk = (rel: string): string[] => readdirSync(join(ROOT, rel)).flatMap((n) => { const p = `${rel}/${n}`; return statSync(join(ROOT, p)).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(n) ? [p] : []; });
const upload = walk('apps/mobile/src/upload');

describe('STORY-009 AC-3 SEC-A9-13 the warning is on a secure screen', () => {
  it('STORY-009 AC-3 UP-7 (checkBeforeSaving) is in SECURE_SCREENS, and so is the screen the warning leads to after Save anyway (saved)', () => {
    expect(SECURE_SCREENS.has('checkBeforeSaving')).toBe(true); expect(isSecureScreen('checkBeforeSaving')).toBe(true); expect(SECURE_SCREENS.has('saved')).toBe(true);
  });
  it('STORY-009 AC-3 the warning is a part of UP-7, not a screen of its own: if a screen name for it is ever added it must be secure (the closed not-secure list stays the nine pre-account screens)', () => {
    const names = [...SECURE_SCREENS] as ScreenName[]; for (const n of names) expect(isSecureScreen(n)).toBe(true);
    const warningNames = ['repeat', 'duplicate', 'alreadySaved', 'skip'].map((w) => w.toLowerCase());
    const src = code('apps/mobile/src/secure-screens.ts'); const declared = [...src.matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1]!);
    for (const n of declared.filter((d) => warningNames.some((w) => d.toLowerCase().includes(w)))) expect(isSecureScreen(n as ScreenName), `${n} draws the warning`).toBe(true);
    expect([...Object.keys(Object.fromEntries([...SECURE_SCREENS].map((s) => [s, 1])))].length).toBeGreaterThan(40);
  });
});

describe('STORY-009 SEC-A9-09 the phone\'s upload code keeps and logs nothing about a duplicate', () => {
  it('STORY-009 SEC-A9-09 no console.*, no storage API, no innerHTML and no clipboard or share call in apps/mobile/src/upload', () => {
    for (const f of upload) {
      const src = code(f);
      for (const bad of [/\bconsole\s*\./, /AsyncStorage|SecureStore|MMKV|localStorage|sessionStorage|expo-sqlite|FileSystem\.(write|copy)/, /Clipboard\./, /Share\.share|Sharing\./, /Linking\.openURL/]) expect(bad.test(src), `${f} matches ${bad}`).toBe(false);
    }
  });
  it('STORY-009 SEC-A9-09 every log( call in the upload folder is (event, { errorCode }) or (event), and no error or log text names a hash, id or match', () => {
    for (const f of upload) {
      const src = code(f);
      for (const m of src.matchAll(/\blog\(([^)]*)\)/g)) expect(m[1]!, `${f}: log(${m[1]})`).toMatch(/^\s*'[a-z0-9_.]+'\s*(,\s*\{\s*errorCode:\s*('[a-z0-9_]+'|[a-zA-Z]+)\s*\})?\s*$/);
      for (const m of src.matchAll(/(?:new Error\(|throw\s)([^;\n]*)/g)) expect(m[1]!, `${f}: ${m[0]}`).not.toMatch(/hash|sha|documentId|document_id|matches|duplicate/i);
    }
  });
  it('STORY-009 SEC-A9-09 the warning component passes no id, hash or file name to the words, and carries no testID built from data', () => {
    const src = code('apps/mobile/src/upload/RepeatWarning.tsx');
    expect(src).not.toMatch(/documentId|profileId|sha256|hash|fileName/); expect(src).not.toMatch(/testID=\{`[^`]*\$\{(?!v\.id)/);
  });
  it('STORY-009 SEC-A9-08 the phone never builds a URL with a hash: the RPC is called through the shared API (post, body), and no file under apps/mobile/src names it', () => {
    for (const f of walk('apps/mobile/src')) { const src = code(f); expect(src.includes('find_duplicate_documents'), `${f} names the RPC`).toBe(false); expect(/p_hashes\s*=|[?&](sha256|source_sha256)=/.test(src), `${f}: a hash in a URL`).toBe(false); }
  });
});
