// STORY-110 security review, A1 and A3 (Android). AppRoot needs native modules, so its wiring is read from the source.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const root = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');

describe('STORY-110 AC1 the "agree again" step cannot be walked past (Android)', () => {
  it('STORY-110 AC1 Back from an invite link problem, while signed in, returns to the step and not to Home', () => {
    expect(root).toMatch(/<InviteProblemScreen [^\n]*onBack=\{\(\) => \(signedIn \? fromCard\(\) : leaveInvite\(\)\)\}/);
  });
  it('STORY-110 AC1 a deletion asked for from the step leaves nothing of it for the next sign-in', () => {
    const line = root.split('\n').find((l) => l.includes('const deletedHere =')) ?? '';
    for (const clear of ['setReconsent(null)', 'setUpdateNeeded(null)', 'setAskLater(null)', 'setAside(null)', 'setDataRow(null)', 'setNewOwner(null)', 'setCanDelete(false)', 'agreeCheck.current = null']) expect(line, clear).toContain(clear);
  });
});
