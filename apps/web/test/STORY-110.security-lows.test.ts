// STORY-110 security review, A2 (web). App needs a browser, so its wiring is read from the source.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

describe('STORY-110 AC1 a late answer of an ended session (web)', () => {
  it('STORY-110 AC1 the step is not set up once the check that asked for it is gone (signed out, or signed in anew)', () => {
    // nothing is waited for between the last look at the session and the step, so no late answer can arrive in between
    const body = /\n {2}function showAgreeAgain\([\s\S]*?\n {2}\}\n/.exec(app)?.[0] ?? '';
    expect(body).toContain("setGate({ k: 'reconsent'");
    expect(body).not.toMatch(/await|\.then\(/);
    expect(app).toMatch(/if \(!live\) return;\n\s*if \(c && c\.decision !== 'none'\) showAgreeAgain\(c\);/);
    expect(app).toMatch(/if \(!askLater \|\| auth !== 'in' \|\| gate\.k !== 'ok'[^\n]*\) return;\n\s*setAskLater\(null\);[^\n]*\n\s*showAgreeAgain\(askLater\);/);
  });
  it('STORY-110 AC1 the answer of a later check counts only for the session that asked', () => {
    expect(app).toMatch(/const check = agreeCheck\.current;[\s\S]{0,200}check\?\.recheck\(\)\.then\(\(c\) => \{ if \(c && c\.decision !== 'none' && agreeCheck\.current === check\) setAskLater\(c\); \}\)/);
    expect(app.match(/\.recheck\(\)/g)).toHaveLength(1);
  });
});
