// STORY-101: "nobody is withdrawn" is only ever the server saying so. A 200 whose body was cut, or is not the answer, is a failure (as getAboutYou and the saved cards already are).
import { describe, expect, it } from 'vitest';
import { createFamilyApi } from '../src/family-api.ts';

const answering = (body: string) => createFamilyApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: (async () => new Response(body, { status: 200 })) as unknown as typeof fetch });

describe('STORY-101 an unreadable list of withdrawn profiles', () => {
  it.each([['an empty body', ''], ['a cut body', '{"profiles":[{"profile_id":'], ['another object', '{}'], ['not a list', '{"profiles":null}']])('STORY-101 %s is a failure, never "nobody withdrawn"', async (_name, body) => {
    expect((await answering(body).listWithdrawn('t')).ok).toBe(false);
  });
  it('STORY-101 an empty list is an answer', async () => {
    expect(await answering('{"profiles":[]}').listWithdrawn('t')).toEqual({ ok: true, withdrawn: [] });
  });
});
