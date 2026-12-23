// STORY-092 AC7, AC9: the answer about one child never closes or marks the dialog of another.
import { describe, expect, it } from 'vitest';
import { approvalInitial, approvalReducer, type ApprovalAction } from '../src/index.ts';

const run = (...actions: ApprovalAction[]) => actions.reduce(approvalReducer, approvalInitial);
const secondOpen = run({ t: 'open', id: 'kid-1' }, { t: 'start' }, { t: 'cancel' }, { t: 'open', id: 'kid-2' });

describe('STORY-092 a late answer about another child', () => {
  for (const t of ['approved', 'declined', 'fail', 'dismiss'] as const) {
    it(`STORY-092 AC9 "${t}" for the first child leaves the second child's dialog as it is`, () => {
      expect(approvalReducer(secondOpen, { t, id: 'kid-1' })).toEqual(secondOpen);
    });
  }
  it('STORY-092 AC9 a late "declined" after the dialog was closed says nothing', () => {
    expect(run({ t: 'open', id: 'kid-1' }, { t: 'start' }, { t: 'cancel' }, { t: 'declined', id: 'kid-1' })).toEqual(approvalInitial);
  });
  it('STORY-092 AC7 the answer for the open child still counts', () => {
    expect(approvalReducer(secondOpen, { t: 'fail', id: 'kid-2' }).busy).toBe('failed');
  });
});
