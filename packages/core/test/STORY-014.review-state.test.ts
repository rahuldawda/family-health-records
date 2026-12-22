// STORY-014 AC-2, AC-3, AC-7 and the contract's section 8 (S5-A11): what the person sees and what happens next for each answer of the server, as a pure state machine. Plan: docs/testing/s5/S5-A11.md ("VR save outcomes", "HOLD", D1, D3).
// Words and ids: docs/design/contracts/S5-A11.md sections 3 and 8, with the team lead's decisions of 22 Dec 2026: only "Yes, it matches" and "Not a test result" are held and have Undo; "Value changed." has no Undo; the range is read-only; a held answer that fails after the person left shows `review-last-failed`.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/review/answer.ts
//   outcomeOf(answer: ServerAnswer, reread?: { stillWaiting: boolean; mayAnswer: boolean }): Outcome
//     ServerAnswer = { ok: true } | { ok: false; status: number; code?: string; message?: string } | { ok: false; network: true } | { ok: false; timeout: true }
//       (PostgREST: 42501 with message 'invalid_transition' or 'not_allowed'; P0001 with 'invalid_value' or 'rate_limited'; the guard's words are matched, never shown)
//     Outcome = { show: 'next' | 'gone' | 'refused' | 'limit' | 'field-error' | 'save-error'; testId: string | null; retryTestId: string | null; messageKey: string | null; next: boolean; keepAnswer: boolean; removeControls: boolean }
//     `reread` is what the screen found when it read the value again; only 42501 not_allowed uses it (omitted: the value is treated as still waiting for a caller who may answer).
//   cropOutcomeOf(answer: { ok: true } | { ok: false; status?: number }): { show: 'picture' | 'crop-failed'; testId: string | null; answersAllowed: true; retry: boolean }   (sign-download 404, 429 or any failure)
//   heldOutcomeOf(kind: 'transient' | 'gone' | 'unauthorized'): { show: 'last-failed' | null; testId: string | null; messageKey: string | null; requeue: boolean }
//   snackbarOf(kind: 'matches' | 'notResult' | 'change' | 'unreadable'): { messageKey: string; undo: boolean; held: boolean }
//   mayAnswerAs({ role: 'owner' | 'caregiver' | 'member' | 'viewer'; ownProfileId: string | null; personId: string }): boolean       Owner and Caregiver any person, Member own person only, Viewer never (STORY-014 AC-7)
//   onlyTheseWho({ personName: string | null }) -> { key: string; values: Record<string, string> }                                     the "Only the owner, a caregiver or <name> can check these" line (NAVIGATION 11.4)
//   pendingTransitionAllowed: not exported. No function sends `pending`.
import { describe, expect, it } from 'vitest';
// the catalogue is read through the i18n package by a relative path: core does not depend on it, and this PR adds no dependency (SEC-A11-10)
import { createI18n } from '../../i18n/src/index.ts';
import { cropOutcomeOf, heldOutcomeOf, mayAnswerAs, onlyTheseWho, outcomeOf, snackbarOf } from '../src/review/answer.ts';

const { instance } = createI18n({ locale: 'en-IN' });
const t = (key: string | null, values: Record<string, unknown> = {}) => instance.t(key as string, values) as string;

describe('STORY-014 AC-2 save outcomes: success', () => {
  it('STORY-014 AC-2 success: the next value loads in place, no error is shown, the answer is not kept', () => {
    expect(outcomeOf({ ok: true })).toMatchObject({ show: 'next', next: true, testId: null, keepAnswer: false, removeControls: false });
  });
});

describe('STORY-014 AC-2 save outcomes: the server says no (contract section 8)', () => {
  it('STORY-014 AC-2 42501 invalid_transition (someone else answered it): review-gone, then the next value loads; words "This value is not waiting any more."', () => {
    const o = outcomeOf({ ok: false, status: 403, code: '42501', message: 'invalid_transition' });
    expect(o).toMatchObject({ show: 'gone', testId: 'review-gone', next: true, removeControls: false, keepAnswer: false });
    expect(t(o.messageKey)).toBe('This value is not waiting any more.');
  });
  it('STORY-014 AC-2 42501 not_allowed with the report in Trash or the value gone (re-read: no longer waiting): review-gone and the next value', () => {
    const o = outcomeOf({ ok: false, status: 403, code: '42501', message: 'not_allowed' }, { stillWaiting: false, mayAnswer: true });
    expect(o).toMatchObject({ show: 'gone', testId: 'review-gone', next: true, removeControls: false });
  });
  it("STORY-014 AC-7 42501 not_allowed, the value still waits and the person's role changed: review-refused, the answer controls are removed, no next value; words \"You can't change this person's records\"", () => {
    const o = outcomeOf({ ok: false, status: 403, code: '42501', message: 'not_allowed' }, { stillWaiting: true, mayAnswer: false });
    expect(o).toMatchObject({ show: 'refused', testId: 'review-refused', next: false, removeControls: true });
    expect(t(o.messageKey)).toBe("You can't change this person's records");
  });
  it('STORY-014 AC-8 P0001 invalid_value: a field error "Enter a number" on the value field, the sheet stays open, the answer is kept', () => {
    const o = outcomeOf({ ok: false, status: 400, code: 'P0001', message: 'invalid_value' });
    expect(o).toMatchObject({ show: 'field-error', next: false, keepAnswer: true });
    expect(t(o.messageKey)).toBe('Enter a number');
  });
  it('STORY-014 AC-2 P0001 rate_limited: review-limit "You have made many changes in the last hour. Try again later.", no retry button, nothing sent in a loop', () => {
    const o = outcomeOf({ ok: false, status: 400, code: 'P0001', message: 'rate_limited' });
    expect(o).toMatchObject({ show: 'limit', testId: 'review-limit', next: false, retryTestId: null });
    expect(t(o.messageKey)).toBe('You have made many changes in the last hour. Try again later.');
  });
  it('STORY-014 AC-2 a network failure, a 5xx and a time-out: review-save-error with review-save-retry; the value stays on screen and the answer stays chosen; words "We could not save. Your answer is kept. Try again."', () => {
    for (const a of [{ ok: false as const, network: true as const }, { ok: false as const, status: 500 }, { ok: false as const, status: 503 }, { ok: false as const, status: 504 }, { ok: false as const, timeout: true as const }]) {
      const o = outcomeOf(a);
      expect(o, JSON.stringify(a)).toMatchObject({ show: 'save-error', testId: 'review-save-error', retryTestId: 'review-save-retry', next: false, keepAnswer: true, removeControls: false });
      expect(t(o.messageKey)).toBe('We could not save. Your answer is kept. Try again.');
    }
  });
  it('STORY-096 AC-3 no outcome carries the server text: the PostgREST message, details and hint are never in the result, only fixed keys', () => {
    const o = outcomeOf({ ok: false, status: 400, code: 'P0001', message: 'invalid_value CANARY-RAW 142 mg/dL LDL' });
    expect(JSON.stringify(o)).not.toMatch(/CANARY|142|LDL|mg\/dL/);
    for (const a of [{ ok: false as const, status: 403, code: '42501', message: 'invalid_transition CANARY-MARKER' }, { ok: false as const, status: 418, message: 'CANARY-RAW' }]) expect(JSON.stringify(outcomeOf(a))).not.toMatch(/CANARY/);
  });
  it('STORY-014 AC-2 an answer the table does not know (an unexpected status or code) is a save error that can be retried, never a crash and never "next"', () => {
    for (const a of [{ ok: false as const, status: 418 }, { ok: false as const, status: 400, code: 'XX000' }, { ok: false as const, status: 403, code: '42501', message: 'something_new' }]) {
      const o = outcomeOf(a);
      expect(o.next, JSON.stringify(a)).toBe(false); expect(o.show).toBe('save-error'); expect(o.retryTestId).toBe('review-save-retry');
    }
  });
});

describe('STORY-014 AC-1 the picture: sign-download 404, 429 or failure never blocks an answer', () => {
  it('STORY-014 AC-1 a 404, a 429 and a failure give review-crop-failed with answers still allowed; the picture shows on success', () => {
    expect(cropOutcomeOf({ ok: true })).toMatchObject({ show: 'picture', testId: null, answersAllowed: true });
    for (const a of [{ ok: false as const, status: 404 }, { ok: false as const, status: 429 }, { ok: false as const, status: 500 }, { ok: false as const }]) {
      expect(cropOutcomeOf(a), JSON.stringify(a)).toMatchObject({ show: 'crop-failed', testId: 'review-crop-failed', answersAllowed: true });
    }
  });
  it('STORY-014 AC-1 a 429 adds nothing new on screen: the same state as any other failure, with no wait time or count in it', () => {
    expect(cropOutcomeOf({ ok: false, status: 429 })).toEqual({ ...cropOutcomeOf({ ok: false, status: 404 }) });
  });
});

describe('STORY-014 AC-2 a held answer that fails after the person left (decision D3)', () => {
  it('STORY-014 AC-2 transient: review-last-failed "We could not save your last answer. It is still waiting." and the value is first in the queue again', () => {
    const o = heldOutcomeOf('transient');
    expect(o).toMatchObject({ show: 'last-failed', testId: 'review-last-failed', requeue: true });
    expect(t(o.messageKey)).toBe('We could not save your last answer. It is still waiting.');
  });
  it('STORY-014 AC-2 gone (invalid_transition, not_allowed on a left screen): silent, nothing to say, the value is no longer waiting; and a 401 is silent too', () => {
    for (const k of ['gone', 'unauthorized'] as const) expect(heldOutcomeOf(k), k).toMatchObject({ show: null, testId: null, messageKey: null, requeue: false });
  });
  it('STORY-014 AC-2 the last-failed words hold no value, marker or name', () => {
    expect(t(heldOutcomeOf('transient').messageKey)).not.toMatch(/\d|LDL|mg/);
  });
});

describe('STORY-014 AC-2 and AC-3 which answers are held, and the words after each (decisions D1, Q15)', () => {
  it('STORY-014 AC-2 "Yes, it matches": held, Undo, "Marked as matching."', () => {
    const s = snackbarOf('matches');
    expect(s).toMatchObject({ undo: true, held: true });
    expect(t(s.messageKey)).toBe('Marked as matching.');
  });
  it('STORY-014 AC-3 "Not a test result": held, Undo, "Removed from your values."', () => {
    const s = snackbarOf('notResult');
    expect(s).toMatchObject({ undo: true, held: true });
    expect(t(s.messageKey)).toBe('Removed from your values.');
  });
  it('STORY-014 AC-2 a typed change (VR-3) and a typed row (VR-4): NOT held, written at once, "Value changed." with no Undo', () => {
    for (const k of ['change', 'unreadable'] as const) {
      const s = snackbarOf(k);
      expect(s, k).toMatchObject({ undo: false, held: false });
      expect(t(s.messageKey)).toBe('Value changed.');
    }
  });
  it('STORY-014 AC-2 the words never offer "Undo" inside the message (the button is its own control, review-undo)', () => {
    for (const k of ['matches', 'notResult', 'change', 'unreadable'] as const) expect(t(snackbarOf(k).messageKey)).not.toMatch(/undo/i);
  });
});

describe('STORY-014 AC-7 who may answer', () => {
  const ME = 'p-me'; const OTHER = 'p-other';
  it('STORY-014 AC-7 Owner and Caregiver for any person; Member for their own person only; a Viewer never', () => {
    const table: Array<['owner' | 'caregiver' | 'member' | 'viewer', string, boolean]> = [
      ['owner', ME, true], ['owner', OTHER, true], ['caregiver', ME, true], ['caregiver', OTHER, true],
      ['member', ME, true], ['member', OTHER, false], ['viewer', ME, false], ['viewer', OTHER, false],
    ];
    for (const [role, personId, want] of table) expect(mayAnswerAs({ role, ownProfileId: ME, personId }), `${role} on ${personId}`).toBe(want);
  });
  it('STORY-014 AC-7 a Member with no own profile, and an unknown role, may not answer (fail closed)', () => {
    expect(mayAnswerAs({ role: 'member', ownProfileId: null, personId: 'p-x' })).toBe(false);
    expect(mayAnswerAs({ role: 'stranger' as never, ownProfileId: 'p-x', personId: 'p-x' })).toBe(false);
    expect(mayAnswerAs({ role: undefined as never, ownProfileId: 'p-x', personId: 'p-x' })).toBe(false);
  });
  it('STORY-014 AC-7 the line for people who may not answer reads "Only the owner, a caregiver or <name> can check these", with no undefined or empty placeholder when the name is not known', () => {
    const w = onlyTheseWho({ personName: 'Asha' });
    expect(t(w.key, w.values)).toBe('Only the owner, a caregiver or Asha can check these');
    const none = onlyTheseWho({ personName: null });
    expect(t(none.key, none.values)).toMatch(/^Only the owner, a caregiver/);
    expect(t(none.key, none.values)).not.toMatch(/undefined|null|\{\{/);
  });
});
