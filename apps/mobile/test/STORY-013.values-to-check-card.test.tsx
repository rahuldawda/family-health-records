// STORY-013 AC-8 (S5-A11, mobile unit): the entry other screens use to open Values to check, who may use it, and the Home slot that draws nothing until its counts are known. Plan: docs/testing/s5/S5-A11.md ("Home card", "The Check them lines").
// The card rule (some waiting, some checked, the reader may answer, never with the S5-B8 waiting panel) is proved against the real stack in e2e/mobile/STORY-013-routing.yaml and e2e/web/STORY-013-routing.spec.ts: the counts come from the server.
// O1 (22 Dec 2026): with auto-accept on, the first state of most people is "nothing checked yet", where the waiting panel (S5-B8) carries "Check them", so the card must not appear there.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { clearReviewAccess, mayAnswer, openValuesToCheck, registerReviewOpener, reviewTarget, setReviewAccess } from '../src/review/access.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ValuesToCheckSlot } = await import('../src/home/ValuesToCheckSlot.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
afterEach(() => { clearReviewAccess(); registerReviewOpener(null); });

describe('STORY-014 AC-7 mayAnswer is the one rule for every entry and for the Home card', () => {
  const ME = 'p-me'; const OTHER = 'p-other';
  it('STORY-014 AC-7 Owner and Caregiver for any person, Member for their own person only, Viewer never', () => {
    for (const [role, mine, theirs] of [['owner', true, true], ['caregiver', true, true], ['member', true, false], ['viewer', false, false]] as const) {
      setReviewAccess({ role, ownPersonId: ME });
      expect(mayAnswer(ME), `${role} own`).toBe(mine); expect(mayAnswer(OTHER), `${role} other`).toBe(theirs);
    }
  });
  it('STORY-014 AC-7 fail closed: before the role is known, after sign-out, for an empty person, and for a Member with no own person', () => {
    expect(mayAnswer(ME)).toBe(false);
    setReviewAccess({ role: 'owner', ownPersonId: ME }); expect(mayAnswer('')).toBe(false);
    setReviewAccess({ role: 'member', ownPersonId: null }); expect(mayAnswer(ME)).toBe(false);
    clearReviewAccess(); expect(mayAnswer(ME)).toBe(false);
  });
});

describe('STORY-013 AC-8 openValuesToCheck(personId, documentId?) is the entry the Check them lines call', () => {
  it('STORY-013 AC-8 it asks the app root to open VR-1 for that person: the person is kept in memory (the screen state of the app root owns the screen)', () => {
    const open = vi.fn(); registerReviewOpener(open);
    openValuesToCheck('p-asha');
    expect(open).toHaveBeenCalledTimes(1);
    expect(reviewTarget()).toEqual({ personId: 'p-asha', documentId: null });
  });
  it('STORY-014 AC-1 with a report it starts at that report\'s first waiting value', () => {
    const open = vi.fn(); registerReviewOpener(open);
    openValuesToCheck('p-asha', 'doc-1');
    expect(reviewTarget()).toEqual({ personId: 'p-asha', documentId: 'doc-1' });
    expect(open).toHaveBeenCalledTimes(1);
  });
  it('STORY-014 AC-7 the entry does not check the role (VR-1 shows review-readonly itself) and does not throw before the app root registered itself', () => {
    setReviewAccess({ role: 'viewer', ownPersonId: null });
    expect(() => openValuesToCheck('p-asha')).not.toThrow();
    expect(reviewTarget().personId).toBe('p-asha');
  });
  it('STORY-013 AC-8 signing out forgets the person and the report the review was opened for', () => {
    openValuesToCheck('p-asha', 'doc-1'); clearReviewAccess();
    expect(reviewTarget()).toEqual({ personId: null, documentId: null });
  });
});

describe('STORY-013 AC-8 the Home slot draws nothing until its counts are known', () => {
  it('STORY-013 AC-8 with no person, no token or no family the slot is empty (S5-0b: nothing visible changes)', () => {
    expect(render(<ValuesToCheckSlot />)).toBe('');
    expect(render(<ValuesToCheckSlot {...({ look: 'calm', online: true } as object)} />)).toBe('');
  });
  it('STORY-013 AC-8 a Viewer gets no card, and the waiting panel\'s own "Check them" is not this slot\'s', () => {
    setReviewAccess({ role: 'viewer', ownPersonId: null });
    expect(render(<ValuesToCheckSlot />)).not.toContain('review-card');
  });
});
