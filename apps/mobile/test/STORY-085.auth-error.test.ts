// STORY-085 AC4 / STORY-086: a server error is not "offline". auth-js uses AuthRetryableFetchError for both a request that never got an answer (status 0)
// and an HTTP 500 to 530; only the first is a network failure.
import { describe, expect, it } from 'vitest';
import { signInWithGoogle } from '@fhr/core';
import { authResultFromError } from '../src/auth-error.ts';

const google = { getIdToken: async () => ({ ok: true as const, idToken: 'x', nonce: 'n' }) };
const statusFor = (error: Parameters<typeof authResultFromError>[0]) =>
  signInWithGoogle({ google, auth: { signInWithIdToken: async () => authResultFromError(error) } }).then((r) => r.status);

describe('STORY-085 AC4 what a sign-in error means', () => {
  it('STORY-085 AC4 a request that got no answer (status 0, or none) is offline', async () => {
    expect(await statusFor({ name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 })).toBe('offline');
    expect(await statusFor({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toBe('offline');
  });
  it('STORY-085 AC4 an HTTP 500 to 530 from the server is a failure, not "offline"', async () => {
    for (const status of [500, 502, 503, 530]) expect(await statusFor({ name: 'AuthRetryableFetchError', message: 'server error', status }), String(status)).toBe('failed');
  });
  it('STORY-086 the invite-only marker is still recognised, and success is success', async () => {
    expect(await statusFor({ name: 'AuthApiError', message: 'Database error: invite_only', status: 422 })).toBe('invite_only');
    expect(await statusFor(null)).toBe('signed_in');
  });
});
