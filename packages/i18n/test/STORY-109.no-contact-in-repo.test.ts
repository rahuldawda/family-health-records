// STORY-109 AC5: the two public build values are the only source of the contact. No file holds a real name or address: whatever is tracked in git either takes the value from the build or uses a made-up one.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../../..');
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const read = (f: string): string => readFileSync(resolve(root, f), 'utf8');
/** An address whose domain is reserved for examples and tests (RFC 2606). */
const madeUp = (email: string): boolean => /@([a-z0-9-]+\.)*(example|test|invalid)$/i.test(email);
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

/** What the app is built from and what its database and pages are filled with. */
const shipped = tracked.filter((f) => /^(apps\/(web|mobile)\/(src|app|public)\/|packages\/[^/]+\/(src|locales)\/|backend\/supabase\/(migrations\/|seed|functions\/)|docs\/compliance\/consent-texts\/)/.test(f) && !/\.(png|jpe?g|webp|pdf|ttf|woff2?|traineddata|gz|onnx)$/i.test(f));

describe('STORY-109 AC-5 the contact is never in the repository', () => {
  it('STORY-109 AC-5 no app source, catalogue, consent text, migration or seed holds an email address that could be a real one', () => {
    expect(shipped.length).toBeGreaterThan(100);
    const found = shipped.flatMap((f) => (read(f).match(EMAIL) ?? []).filter((e) => !madeUp(e)).map(() => f));
    expect(found).toEqual([]);
  });

  it('STORY-109 AC-5 wherever a file gives one of the two build values, it is taken from the settings or is made up', () => {
    const bad: string[] = [];
    const given = /\b(?:VITE_|EXPO_PUBLIC_)?PRIVACY_CONTACT_(NAME|EMAIL)\b\s*[:=]\s*(["'`]?)([^\n"'`;,)}]*)/g;
    for (const f of tracked.filter((x) => /\.(ya?ml|sh|[cm]?[jt]sx?|json|env|example)$|(^|\/)\.env/.test(x))) {
      for (const m of read(f).matchAll(given)) {
        const value = m[3]!.trim();
        const fine = value === '' || value.startsWith('$') || value.startsWith('process.env') || value.startsWith('secret ') || value.startsWith('import.meta') || (m[1] === 'EMAIL' ? madeUp(value) : /^(Example|Test)\b/.test(value)) || /^(NAME|EMAIL|name|email|contact|c)\b/.test(value);
        if (!fine) bad.push(`${f}: ${m[0].slice(0, 40)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('STORY-109 AC-5 no catalogue string holds an address or a mailto link', () => {
    for (const f of tracked.filter((x) => /^packages\/i18n\/locales\/.+\.json$/.test(x))) expect(read(f), f).not.toMatch(/mailto:|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/);
  });
});
