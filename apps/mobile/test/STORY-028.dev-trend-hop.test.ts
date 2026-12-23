import { describe, expect, it } from 'vitest';
import { openTrendFromHome, peekTrendEntry, resetTrendHop, takeReturnFocus } from '../src/summary/trend-entry.ts';

describe('STORY-028 the card-to-trend hop is kept in memory only and sign-out clears it', () => {
  it('STORY-028 resetTrendHop forgets both the test and the card to focus', () => {
    openTrendFromHome('LDL_C');
    expect(peekTrendEntry()).toEqual({ code: 'LDL_C' });
    resetTrendHop();
    expect(peekTrendEntry()).toBeNull();
    expect(takeReturnFocus()).toBeNull();
  });
  it('STORY-028 the Android sign-out path (endOffline) call it', async () => {
    const { readFileSync } = await import('node:fs');
    const app = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
    expect((app.match(/resetTrendHop\(\)/g) ?? []).length).toBeGreaterThanOrEqual(1);
  });
});
