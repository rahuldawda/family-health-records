// STORY-096 AC4 and AC6 (security review L-86-1 and L-86-3): only the P0001 words our migrations raise reach a client, and the boundary's answer carries the CORS headers of every other reply.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { OWN_CODES, errorResponseFor, withErrorBoundary } from '../_shared/errors.ts';

const MIGRATIONS = fileURLToPath(new URL('../../migrations', import.meta.url));

describe('STORY-096 AC6 only our own P0001 words pass', () => {
  it('STORY-096 AC6 a lowercase word that is not one of ours is a server_error, not a code', () => {
    expect(errorResponseFor({ code: 'P0001', message: 'some_lowercase_value' })).toEqual({ status: 500, body: { error: 'server_error' } });
    expect(errorResponseFor({ code: 'P0001', message: 'owner_must_transfer' })).toEqual({ status: 409, body: { error: 'owner_must_transfer' } });
  });
  it('STORY-096 AC6 every word a migration raises is on the list (the list cannot drift)', () => {
    const raised = new Set<string>();
    for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith('.sql'))) {
      for (const m of readFileSync(join(MIGRATIONS, f), 'utf8').matchAll(/raise exception '([a-z][a-z0-9_]*)'/g)) raised.add(m[1]!);
    }
    expect([...raised].filter((w) => !OWN_CODES.has(w))).toEqual([]);
  });
});

describe('STORY-096 AC4 the boundary answer is readable from a browser', () => {
  it('STORY-096 AC4 the error answer has the CORS headers, and still only { error }', async () => {
    const res = await withErrorBoundary(async () => { throw new Error('Test Patient A'); }, { log: vi.fn() })(new Request('https://example.test/fn', { method: 'POST' }));
    expect(res.status).toBe(500);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(await res.text()).toBe('{"error":"server_error"}');
  });
});
