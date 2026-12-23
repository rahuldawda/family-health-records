// STORY-051: a refused read (401, 403: the guard's "left" case, group-guard.ts) is told apart from a server that cannot answer, so only the second keeps the phone's saved card on screen.
import { describe, expect, it } from 'vitest';
import { createFamilyApi } from '../src/index.ts';

const read = (status: number) => createFamilyApi({ url: 'https://x.invalid', publishableKey: 'k', fetchFn: (async () => new Response('{}', { status })) as typeof fetch }).emergencyCard('t', 'p');

describe('STORY-051 emergency card read failures', () => {
  it.each([401, 403])('STORY-051 %i is refused', async (status) => {
    expect(await read(status)).toEqual({ ok: false, code: 'refused' });
  });
  it.each([404, 500, 503])('STORY-051 %i is a failure', async (status) => {
    expect(await read(status)).toEqual({ ok: false, code: 'failed' });
  });
});
