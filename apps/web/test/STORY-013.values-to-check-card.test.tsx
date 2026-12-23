// STORY-013 AC-8 (S5-A11, web unit): the entry other screens use to open Values to check, who may use it, and the Home slot that draws nothing until its counts are known. Plan: docs/testing/s5/S5-A11.md ("Home card", "The Check them lines").
// The card rule (shown only when some of the Home person's values wait, some were checked, and the reader may answer; never together with the S5-B8 waiting panel) is proved against the real stack in e2e/web/STORY-013-routing.spec.ts: its counts come from the server.
// O1 (22 Dec 2026): with auto-accept on, the first state of most people is "nothing checked yet", where the waiting panel (S5-B8) carries "Check them", so the card must not appear there.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ValuesToCheckSlot } from '../src/home/ValuesToCheckSlot.tsx';
import { clearReviewAccess, mayAnswer, openValuesToCheck, reviewTarget, setReviewAccess } from '../src/review/access.ts';
import { routeOf, reviewValueIdOf } from '../src/router.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
afterEach(() => { clearReviewAccess(); vi.unstubAllGlobals(); });

describe('STORY-014 AC-7 mayAnswer is the one rule for every entry and for the Home card', () => {
  const ME = 'p-me'; const OTHER = 'p-other';
  it('STORY-014 AC-7 Owner and Caregiver for any person, Member for their own person only, Viewer never', () => {
    for (const [role, mine, theirs] of [['owner', true, true], ['caregiver', true, true], ['member', true, false], ['viewer', false, false]] as const) {
      setReviewAccess({ role, ownPersonId: ME });
      expect(mayAnswer(ME), `${role} own`).toBe(mine); expect(mayAnswer(OTHER), `${role} other`).toBe(theirs);
    }
  });
  it('STORY-014 AC-7 fail closed: before the role is known, after sign-out, and for an empty person, nobody may answer', () => {
    expect(mayAnswer(ME)).toBe(false);
    setReviewAccess({ role: 'owner', ownPersonId: ME }); expect(mayAnswer('')).toBe(false);
    clearReviewAccess(); expect(mayAnswer(ME)).toBe(false);
  });
  it('STORY-014 AC-7 a Member with no own person may not answer for anyone', () => {
    setReviewAccess({ role: 'member', ownPersonId: null }); expect(mayAnswer(ME)).toBe(false);
  });
});

describe('STORY-013 AC-8 openValuesToCheck(personId, documentId?) is the entry the Check them lines call', () => {
  const stubBrowser = () => { const push = vi.fn(); vi.stubGlobal('history', { pushState: push, replaceState: vi.fn() }); vi.stubGlobal('window', { dispatchEvent: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), location: { pathname: '/' } }); return push; };
  it('STORY-013 AC-8 it opens VR-1 for that person: the address is /values-to-check, and the person is kept in memory, not in the address', () => {
    const push = stubBrowser();
    openValuesToCheck('p-asha');
    expect(push).toHaveBeenCalledTimes(1);
    expect(push.mock.calls[0]![2]).toBe('/values-to-check');
    expect(String(push.mock.calls[0]![2])).not.toContain('p-asha');
    expect(reviewTarget()).toEqual({ personId: 'p-asha', documentId: null });
  });
  it('STORY-014 AC-1 with a report it starts at that report\'s first waiting value (the report is in memory too, never in the address)', () => {
    const push = stubBrowser();
    openValuesToCheck('p-asha', 'doc-1');
    expect(reviewTarget()).toEqual({ personId: 'p-asha', documentId: 'doc-1' });
    expect(String(push.mock.calls[0]![2])).not.toContain('doc-1');
  });
  it('STORY-014 AC-7 a person who may not answer can still reach the same screen: the entry does not check the role (VR-1 shows review-readonly itself)', () => {
    stubBrowser(); setReviewAccess({ role: 'viewer', ownPersonId: null });
    expect(() => openValuesToCheck('p-asha')).not.toThrow();
    expect(reviewTarget().personId).toBe('p-asha');
  });
});

describe('STORY-014 AC-1 the routes: /values-to-check and /values-to-check/<valueId>, ids only', () => {
  it('STORY-014 AC-1 both addresses are the review route; the value id is read out of the second', () => {
    expect(routeOf('/values-to-check')).toBe('review'); expect(routeOf('/values-to-check/')).toBe('review');
    const id = '8a000000-0000-4000-8000-000000000001';
    expect(routeOf(`/values-to-check/${id}`)).toBe('review'); expect(reviewValueIdOf(`/values-to-check/${id}`)).toBe(id);
    expect(reviewValueIdOf('/values-to-check')).toBeNull();
  });
  it('STORY-014 AC-1 an address with a name, a value or a path inside it is not an id: it is not the review route and gives no id', () => {
    for (const bad of ['/values-to-check/LDL cholesterol 142', '/values-to-check/a/b', '/values-to-check/%20', '/values-to-check/x.y', `/values-to-check/${'a'.repeat(65)}`]) {
      expect(reviewValueIdOf(bad), bad).toBeNull(); expect(routeOf(bad), bad).not.toBe('review');
    }
  });
});

describe('STORY-013 AC-8 the Home slot draws nothing until its counts are known', () => {
  it('STORY-013 AC-8 with no person, no token or no family the slot is empty (S5-0b: nothing visible changes); nothing is drawn for a card never loaded', () => {
    expect(render(<ValuesToCheckSlot />)).toBe('');
    expect(render(<ValuesToCheckSlot look="calm" online />)).toBe('');
    expect(render(<ValuesToCheckSlot token={async () => 'x'} />)).toBe('');
  });
  it('STORY-013 AC-8 the card is never part of the markup of the waiting panel: no review-card id is drawn without counts, and a Viewer gets none', () => {
    setReviewAccess({ role: 'viewer', ownPersonId: null });
    expect(render(<ValuesToCheckSlot />)).not.toContain('review-card');
  });
});
