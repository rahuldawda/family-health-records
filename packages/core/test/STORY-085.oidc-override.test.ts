// Security addendum 6: the Edge Functions' only test override is FHR_TEST_OIDC_JWKS_URL (the issuer is always Google's). The function must refuse
// the override unless it is http:// on a loopback address, a private address, or host.docker.internal, so a stray setting in production can never
// make a public host the source of signing keys. The check is a pure module the functions import:
// backend/supabase/functions/_shared/oidc-override.ts exporting isAllowedJwksOverride(url: string): boolean (no Deno globals, so Node can test it).
import { describe, expect, it } from 'vitest';
import { isAllowedJwksOverride } from '../../../backend/supabase/functions/_shared/oidc-override.ts';

describe('STORY-085 OIDC JWKS override guard', () => {
  it.each([
    'http://127.0.0.1:54990/jwks.json', 'http://localhost:54990/jwks.json', 'http://[::1]:54990/jwks.json', 'http://127.1.2.3/jwks.json',
    'http://10.0.0.5/jwks.json', 'http://172.16.0.1/jwks.json', 'http://172.31.255.255/jwks.json', 'http://192.168.1.10:8080/jwks.json',
    'http://host.docker.internal:54990/jwks.json',
  ])('STORY-085 allows %s', (u) => { expect(isAllowedJwksOverride(u)).toBe(true); });

  it.each([
    ['Google itself', 'https://www.googleapis.com/oauth2/v3/certs'],
    ['https on loopback (only http is accepted)', 'https://127.0.0.1/jwks.json'],
    ['a public host', 'http://evil.example.test/jwks.json'],
    ['a public host that starts like loopback', 'http://127.0.0.1.evil.example.test/jwks.json'],
    ['user-info trick', 'http://127.0.0.1@evil.example.test/jwks.json'],
    ['172.32 (outside the private range)', 'http://172.32.0.1/jwks.json'],
    ['172.15 (outside the private range)', 'http://172.15.0.1/jwks.json'],
    ['the cloud metadata address', 'http://169.254.169.254/latest/meta-data'],
    ['a look-alike of host.docker.internal', 'http://host.docker.internal.evil.example.test/jwks.json'],
    ['a public IP', 'http://8.8.8.8/jwks.json'],
    ['0.0.0.0', 'http://0.0.0.0/jwks.json'],
    ['a file URL', 'file:///etc/passwd'],
    ['empty', ''],
    ['not a URL', 'jwks.json'],
  ])('STORY-085 refuses %s', (_n, u) => { expect(isAllowedJwksOverride(u)).toBe(false); });
});
