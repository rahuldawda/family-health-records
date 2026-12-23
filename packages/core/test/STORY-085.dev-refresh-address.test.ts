// Which requests count as a token refresh, whatever the order of what the address carries (the check no longer uses one pattern over the whole address).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limitRefresh } from '../src/api-fetch.ts';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const ends = async (url: string, method: string): Promise<boolean> => {
  let ended = false;
  void limitRefresh((() => new Promise<Response>(() => {})) as unknown as typeof fetch)(url, { method }).catch(() => { ended = true; });
  await vi.advanceTimersByTimeAsync(15_000);
  return ended;
};

describe('STORY-085 which request is a refresh', () => {
  it.each([
    ['https://x.test/auth/v1/token?grant_type=refresh_token', 'POST', true],
    ['https://x.test/auth/v1/token?a=1&grant_type=refresh_token&b=2', 'POST', true],
    ['https://x.test/auth/v1/token?grant_type=refresh_token#x', 'POST', true],
    ['https://x.test/auth/v1/token?grant_type=id_token', 'POST', false],
    ['https://x.test/auth/v1/token?grant_type=refresh_token_other', 'POST', false],
    ['https://x.test/auth/v1/token?grant_type=id_token#&grant_type=refresh_token', 'POST', false],
  ])('STORY-085 %s: limited %s %s', async (url, method, want) => { expect(await ends(url, method)).toBe(want); });
  it('STORY-085 a very long address is decided at once', () => {
    vi.useRealTimers();
    const from = performance.now();
    void limitRefresh((() => new Promise<Response>(() => {})) as unknown as typeof fetch)(`https://x.test${'/auth/v1/token?'.repeat(50_000)}`, { method: 'POST' });
    expect(performance.now() - from).toBeLessThan(1_000);
  });
});
