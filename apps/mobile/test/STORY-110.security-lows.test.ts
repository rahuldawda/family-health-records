// STORY-110 security review, A1 to A3 (Android). AppRoot needs native modules, so its wiring is read from the source.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');

describe('STORY-110 AC1 the "agree again" step cannot be walked past (Android)', () => {
  it('STORY-110 AC1 Back from an invite link problem, while signed in, returns to the step and not to Home', () => {
    expect(root).toMatch(/<InviteProblemScreen [^\n]*onBack=\{\(\) => \(signedIn \? fromCard\(\) : leaveInvite\(\)\)\}/);
  });
  it('STORY-110 AC1 an answer that arrives for an earlier session or person opens no gate (A2)', () => {
    const body = root.slice(root.indexOf('const showAgreeAgain ='), root.indexOf('const enterApp ='));
    const kept = body.indexOf('const check = agreeCheck.current;');
    const dropped = body.indexOf('if (!signedInRef.current || agreeCheck.current !== check) return;');
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(body.indexOf('await '));
    expect(dropped).toBeGreaterThan(body.lastIndexOf('await '));
    expect(dropped).toBeLessThan(body.indexOf('setUpdateNeeded('));
  });
  it('STORY-110 AC1 a deletion asked for from the step leaves nothing of it for the next sign-in', () => {
    const line = root.split('\n').find((l) => l.includes('const deletedHere =')) ?? '';
    for (const clear of ['setReconsent(null)', 'setUpdateNeeded(null)', 'setAskLater(null)', 'setAside(null)', 'setDataRow(null)', 'setNewOwner(null)', 'setCanDelete(false)', 'agreeCheck.current = null']) expect(line, clear).toContain(clear);
  });
});
