// STORY-028 (security review of #114, Low): when the server has refused the session, the Home summary removes the values it has drawn on the next read; without a connection it keeps them.
// The real session manager and summary controller run. Synthetic data only.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createSessionManager, createSummaryController, type RefreshResult, type Session, type SummaryApi } from '@fhr/core';
import { summaryReader } from '../src/summary/summary-read.ts';

const settle = () => new Promise((r) => setTimeout(r, 0));

/** A signed-in summary with drawn values, after which the access token runs out and the refresh answers `then`. */
async function drawn(then: RefreshResult) {
  let now = 0;
  let stored: Session | null = { accessToken: 'synthetic-access', refreshToken: 'synthetic-refresh', expiresAt: 100 };
  const manager = createSessionManager({ store: { load: async () => stored, save: async (s) => { stored = s; }, clear: async () => { stored = null; } }, refresh: async () => then, revoke: async () => {}, now: () => now, wipeCache: async () => {} });
  const read = vi.fn(async () => ({ ok: true as const, rows: [], pending: 0, reports: 1 }));
  const c = createSummaryController(summaryReader({ read } as unknown as SummaryApi, manager, () => manager.getAccessToken()));
  c.show('p1');
  await settle();
  expect(c.state().view.kind).toBe('empty_read');
  now = 200_000;
  return { c, read, manager, endElsewhere: () => { stored = null; } };
}

describe('STORY-028 the Home summary and a refused session (web)', () => {
  it('STORY-028 refused: the drawn summary is removed on the return to Home, and nothing is asked without a session', async () => {
    const r = await drawn({ ok: false, reason: 'invalid' });
    r.c.refresh();
    await settle();
    expect(r.manager.state()).toBe('needs_sign_in');
    expect(r.c.state().view.kind).toBe('error');
    r.c.refresh();
    await settle();
    expect(r.c.state().view.kind).toBe('error');
    expect(r.read).toHaveBeenCalledTimes(1);
  });
  it('STORY-028 ended elsewhere (the stored session is gone, as after a sign-out in another tab): the drawn summary is removed on the next read', async () => {
    const r = await drawn({ ok: false, reason: 'network' });
    r.endElsewhere();
    r.c.refresh();
    await settle();
    expect(r.manager.state()).toBe('signed_out');
    expect(r.c.state().view.kind).toBe('error');
    expect(r.read).toHaveBeenCalledTimes(1);
  });
  it('STORY-028 no connection for the refresh: the drawn summary stays', async () => {
    const r = await drawn({ ok: false, reason: 'network' });
    r.c.refresh();
    await settle();
    expect(r.c.state().view.kind).toBe('empty_read');
  });
  it('STORY-028 the app reads the summary through this reader', () => {
    const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
    expect(app).toMatch(/summaryReader\(s\.summary, s\.manager, getToken\)/);
  });
});
