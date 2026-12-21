import { describe, expect, it } from 'vitest';
import { mayEnterOffline } from '../src/offline/cold-start.ts';

describe('STORY-051 AC3 an offline cold start reaches Home, with or without a saved copy (a damaged store is wiped: the card then says it is not saved)', () => {
  it('STORY-051 offline: in whatever the copy; online: never (a status that cannot be read never opens the family)', () => {
    for (const savedCopy of ['ready', 'empty', 'unavailable', null] as const) expect(mayEnterOffline({ phoneOnline: false, savedCopy }), String(savedCopy)).toBe(true);
    expect(mayEnterOffline({ phoneOnline: true, savedCopy: 'ready' })).toBe(false);
  });
});
