// STORY-110 security review, A2 (web). App needs a browser, so its wiring is read from the source.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

describe('STORY-110 AC1 a late answer of an ended session (web)', () => {
  it('STORY-110 AC1 the step is not set up once the check that asked for it is gone (signed out, or signed in anew)', () => {
    const body = app.slice(app.indexOf('async function showAgreeAgain'), app.indexOf('async function showAgreeAgain') + 1100);
    expect(body).toMatch(/const check = agreeCheck\.current;[\s\S]*await [\s\S]*await [\s\S]*if \(agreeCheck\.current !== check\) return;[^\n]*\n\s*setGate\(\{ k: 'reconsent'/);
  });
});
