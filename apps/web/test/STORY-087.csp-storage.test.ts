// STORY-087 (security design, S4-9): the storage origins the export downloads from are added to connect-src from one build variable, exact https origins only.
import { describe, expect, it } from 'vitest';
import { cspFor, parseStorageOrigins } from '../csp.ts';

const R2 = 'https://abc123.r2.cloudflarestorage.com';
const B2 = 'https://s3.us-west-004.backblazeb2.com';

describe('STORY-087 CSP storage origins', () => {
  it('STORY-087 the generated policy is exactly the template with the origins in connect-src', () => {
    expect(cspFor('https://p.supabase.co', [R2, B2])).toBe(
      `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://p.supabase.co ${R2} ${B2}; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'`,
    );
  });
  it('STORY-087 without origins the policy is the old one', () => {
    expect(cspFor('https://p.supabase.co')).toContain("connect-src 'self' https://p.supabase.co;");
  });
  it.each(['https://*.r2.cloudflarestorage.com', 'https://x.example.com/path', 'https://x.example.com:9000', 'http://x.example.com', 'https://localhost', 'ftp://x.example.com', '*', "https://a.example.com 'unsafe-inline'"])('STORY-087 %j is refused in production', (bad) => {
    expect(() => parseStorageOrigins(bad, { production: true })).toThrow();
  });
  it('STORY-087 more than two origins are refused', () => {
    expect(() => parseStorageOrigins(`${R2} ${B2} https://c.example.com`, { production: false })).toThrow();
  });
  it('STORY-087 a production build without the variable fails; a dev or CI build does not, and may use the local stand-in', () => {
    expect(() => parseStorageOrigins(undefined, { production: true })).toThrow(/VITE_STORAGE_ORIGINS/);
    expect(parseStorageOrigins('', { production: false })).toEqual([]);
    expect(parseStorageOrigins('http://172.17.0.1:54991', { production: false })).toEqual(['http://172.17.0.1:54991']);
  });
  it('STORY-087 two exact https origins pass, separated by a comma or a space', () => {
    expect(parseStorageOrigins(`${R2},${B2}`, { production: true })).toEqual([R2, B2]);
  });
});
