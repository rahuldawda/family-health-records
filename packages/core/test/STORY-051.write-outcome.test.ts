// STORY-051: a write with no answer may have been saved. The state is read again and what is there decides; when it cannot be read, nothing is claimed.
import { describe, expect, it, vi } from 'vitest';
import { writeOutcome } from '../src/write-outcome.ts';

const no = { ok: false as const, code: 'offline' };
describe('STORY-051 writeOutcome', () => {
  it('STORY-051 an answer is taken as it is, and nothing is read', async () => {
    const read = vi.fn(async () => 1);
    expect(await writeOutcome({ ok: true }, read, () => false)).toBe('done');
    expect(await writeOutcome({ ok: false, code: 'forbidden' }, read, () => true)).toBe('failed');
    expect(await writeOutcome(null, read, () => true)).toBe('failed');
    expect(read).not.toHaveBeenCalled();
  });
  it.each([[true, 'done'], [false, 'failed'], [null, 'unread']] as const)('STORY-051 no answer: the state read says %s, so %s', async (says, out) => {
    expect(await writeOutcome(no, async () => 'state', () => says)).toBe(out);
  });
  it('STORY-051 no answer and nothing to read: unread', async () => {
    expect(await writeOutcome(no, async () => null, () => true)).toBe('unread');
  });
});
