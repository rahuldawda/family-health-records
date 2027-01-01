// STORY-121 AC4: the account menu's email comes out of the access token the app already holds. Made-up tokens, no signature.
import { describe, expect, it } from 'vitest';
import { accountEmailFromToken, accountIdFromToken } from '../src/account-id.ts';

const token = (claims: unknown) => `h.${btoa(JSON.stringify(claims)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.s`;
describe('STORY-121 the email in an access token', () => {
  it('STORY-121 AC4 gives the email, and the account id as before', () => {
    const t = token({ sub: 'me', email: 'olive@example.test' });
    expect(accountEmailFromToken(t)).toBe('olive@example.test'); expect(accountIdFromToken(t)).toBe('me');
  });
  it('STORY-121 AC4 gives nothing when it is missing, empty, not text or not readable', () => {
    for (const t of [token({ sub: 'me' }), token({ email: '' }), token({ email: 5 }), token(null), 'h.%%.s', '']) expect(accountEmailFromToken(t)).toBeNull();
  });
});
