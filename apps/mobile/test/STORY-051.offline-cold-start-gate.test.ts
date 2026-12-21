import { describe, expect, it } from 'vitest';
import { mayEnterOffline } from '../src/offline/cold-start.ts';

describe('STORY-051 AC3 an offline cold start reaches Home when a saved copy exists', () => {
  it('STORY-051 offline with a saved copy: in; offline with nothing saved, or unavailable, or unknown: not; online: never (a status that cannot be read never opens the family)', () => {
    expect(mayEnterOffline({ phoneOnline: false, savedCopy: 'ready' })).toBe(true);
    for (const savedCopy of ['empty', 'unavailable', null] as const) expect(mayEnterOffline({ phoneOnline: false, savedCopy })).toBe(false);
    expect(mayEnterOffline({ phoneOnline: true, savedCopy: 'ready' })).toBe(false);
  });
});
