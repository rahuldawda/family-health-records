// STORY-092 AC7, AC9: a decline's message must not outlive its child. Regression: after declining one child, opening the next showed
// "Declined. The profile is deleted." in place of the approval sheet, so the owner could not approve or decline the next child.
import { describe, expect, it } from 'vitest';
import { approvalInitial, approvalReducer, type ApprovalAction } from '../src/index.ts';

const run = (...actions: ApprovalAction[]) => actions.reduce(approvalReducer, approvalInitial);

describe('STORY-092 the approval state', () => {
  it('STORY-092 AC9 decline one child, then open another: the sheet is open for the new child and nothing says "declined"', () => {
    const afterDecline = run({ t: 'open', id: 'kid-1' }, { t: 'askDecline' }, { t: 'start' }, { t: 'declined' });
    expect(afterDecline.declined).toBe(true);
    const next = approvalReducer(afterDecline, { t: 'open', id: 'kid-2' });
    expect(next).toEqual({ id: 'kid-2', confirming: false, declined: false, busy: 'idle' });
  });
  it('STORY-092 AC9 dismissing the message, or cancelling after it, clears it and closes the sheet', () => {
    const declined = run({ t: 'open', id: 'kid-1' }, { t: 'askDecline' }, { t: 'declined' });
    expect(approvalReducer(declined, { t: 'cancel' })).toEqual(approvalInitial);
    expect(approvalReducer(declined, { t: 'dismiss' })).toEqual(approvalInitial);
  });
  it('STORY-092 AC7 Cancel steps back: out of the confirm first, then out of the sheet', () => {
    const confirming = run({ t: 'open', id: 'kid-1' }, { t: 'askDecline' });
    const back = approvalReducer(confirming, { t: 'cancel' });
    expect(back).toEqual({ id: 'kid-1', confirming: false, declined: false, busy: 'idle' });
    expect(approvalReducer(back, { t: 'cancel' })).toEqual(approvalInitial);
  });
  it('STORY-092 N9 a failure keeps the sheet open with the failure shown; approving closes it clean', () => {
    const failed = run({ t: 'open', id: 'kid-1' }, { t: 'start' }, { t: 'fail' });
    expect(failed).toEqual({ id: 'kid-1', confirming: false, declined: false, busy: 'failed' });
    expect(run({ t: 'open', id: 'kid-1' }, { t: 'start' }, { t: 'approved' })).toEqual(approvalInitial);
  });
});
