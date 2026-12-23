// STORY-058 (developer tests; security L2): the saved-copy mode ends together with the screen change, not before the wipe. Cleared earlier, the normal Home is drawn during the wipe and asks for the people.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
const between = (from: string, to: string): string => { const a = app.indexOf(from); const b = app.indexOf(to, a); expect(a).toBeGreaterThan(-1); expect(b).toBeGreaterThan(a); return app.slice(a, b); };

describe('STORY-058 leaving the account from the saved copy', () => {
  it('STORY-058 the wipe itself does not end the saved-copy mode', () => {
    expect(between('const endOffline = useCallback', '}, []);')).not.toContain('setOfflineOnly');
  });
  it.each([
    ['a "no" after reconnect', "if (verdict === 'negative')", 'return; }'],
    ['the family check', 'signOut: async () => { await endOffline', 'now: () =>'],
    ['the sign-out event', "if (event === 'SIGNED_OUT')", '});\n    return () =>'],
    ['Sign out', 'async function signOut()', 'async function unlock'],
    ['Sign in again', 'async function signInAgain', 'void doSignIn();'],
  ])('STORY-058 %s ends it with its screen change, after the wipe', (_n, from, to) => {
    const way = between(from, to);
    expect(way.indexOf('setOfflineOnly(null)')).toBeGreaterThan(way.indexOf('endOffline('));
    expect(way).toMatch(/setOfflineOnly\(null\); [^\n]*setScreen\(|setScreen\([^\n]*setOfflineOnly\(null\)/);
  });
});
