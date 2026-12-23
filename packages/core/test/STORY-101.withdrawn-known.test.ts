// STORY-101: what a screen draws when the withdrawn list cannot be read.
import { describe, expect, it } from 'vitest';
import { noteUndone, noteWithdrawn, withdrawnAfterRead } from '../src/withdrawn-known.ts';

const dates = { undoUntil: '2027-01-01', deleteBy: '2027-02-01', backupsGoneBy: '2027-03-01' };
const one = { profileId: 'p1', canUndo: true, ...dates };
const good = { ok: true as const, withdrawn: [one] };
const bad = { ok: false as const };

describe('STORY-101 the kept withdrawn list', () => {
  it('STORY-101 is not known until a read succeeds, then survives a failed one', () => {
    const api = {};
    expect(withdrawnAfterRead(api, 'a', bad)).toBeNull();
    expect(withdrawnAfterRead(api, 'a', good)).toEqual([one]);
    expect(withdrawnAfterRead(api, 'a', bad)).toEqual([one]);
  });
  it('STORY-101 is never another account\'s or another client\'s', () => {
    const api = {};
    withdrawnAfterRead(api, 'a', good);
    expect(withdrawnAfterRead(api, 'b', bad)).toBeNull();
    expect(withdrawnAfterRead({}, 'a', bad)).toBeNull();
  });
  it('STORY-101 follows a withdrawal and an undo made on this device, and never starts from one', () => {
    const api = {};
    noteWithdrawn(api, 'a', 'p2', dates);
    expect(withdrawnAfterRead(api, 'a', bad)).toBeNull();
    withdrawnAfterRead(api, 'a', good);
    noteWithdrawn(api, 'a', 'p2', dates);
    expect(withdrawnAfterRead(api, 'a', bad)!.map((w) => w.profileId)).toEqual(['p1', 'p2']);
    noteUndone(api, 'a', 'p1');
    expect(withdrawnAfterRead(api, 'a', bad)!.map((w) => w.profileId)).toEqual(['p2']);
  });
});
