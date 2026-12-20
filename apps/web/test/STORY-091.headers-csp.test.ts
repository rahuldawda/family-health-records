// Unit (web-qa): the static headers file served by Cloudflare Pages carries a strict CSP and the other security headers.
// (The build rewrites connect-src to add the Supabase origin; the strict parts checked here do not change.)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const text = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
const csp = /Content-Security-Policy:\s*(.*)/.exec(text)?.[1] ?? '';
const directive = (name: string) => new RegExp(`(?:^|;)\\s*${name}\\s+([^;]*)`).exec(csp)?.[1]?.trim();

describe('STORY-091 _headers', () => {
  it('has a Content-Security-Policy that starts from default-src none', () => {
    expect(directive('default-src')).toBe("'none'");
  });
  it('script-src allows only self: no unsafe-inline, no unsafe-eval, no remote origin', () => {
    expect(directive('script-src')).toBe("'self'");
  });
  it('forbids framing, base-uri changes and form posts', () => {
    expect(directive('frame-ancestors')).toBe("'none'");
    expect(directive('base-uri')).toBe("'none'");
    expect(directive('form-action')).toBe("'none'");
  });
  it('sets nosniff, no-referrer and a restrictive Permissions-Policy', () => {
    expect(text).toMatch(/X-Content-Type-Options:\s*nosniff/);
    expect(text).toMatch(/Referrer-Policy:\s*no-referrer/);
    expect(text).toMatch(/Permissions-Policy:.*camera=\(\)/);
  });
});
