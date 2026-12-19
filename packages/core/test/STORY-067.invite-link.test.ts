// STORY-067 AC1/AC10/AC11 (client side) and SR-31: the app accepts only its own origin and path, reads the token from the
// URL fragment (never the query string, so it never reaches a server log), and requires a 256-bit token (43 base64url
// characters). Reason: docs/security/THREAT_MODEL.md section 6.2.
import { describe, expect, it } from 'vitest';
import { parseInviteLink } from '../src/invite-link.ts';

const TOKEN = 'A'.repeat(21) + 'b-_' + 'C'.repeat(19); // 43 chars, base64url alphabet
const origins = ['https://fhr.example.test'];
const parse = (s: string) => parseInviteLink(s, { allowedOrigins: origins });

describe('STORY-067 invite link parsing', () => {
  it('STORY-067 AC1 reads the token from the fragment of an allowed origin and path', () => {
    expect(TOKEN).toHaveLength(43);
    expect(parse(`https://fhr.example.test/join#t=${TOKEN}`)).toEqual({ token: TOKEN });
  });

  it('STORY-067 trims whitespace around a pasted link (WhatsApp adds line breaks)', () => {
    expect(parse(`  https://fhr.example.test/join#t=${TOKEN}\n`)).toEqual({ token: TOKEN });
  });

  it('STORY-067 a token in the query string is refused (it would reach server logs)', () => {
    expect(parse(`https://fhr.example.test/join?t=${TOKEN}`)).toBeNull();
    expect(parse(`https://fhr.example.test/join?t=${TOKEN}#t=${TOKEN}`)).toEqual({ token: TOKEN });
  });

  it.each([
    ['another origin', `https://evil.example.test/join#t=${TOKEN}`],
    ['user-info trick', `https://fhr.example.test@evil.example.test/join#t=${TOKEN}`],
    ['plain http', `http://fhr.example.test/join#t=${TOKEN}`],
    ['another path', `https://fhr.example.test/privacy#t=${TOKEN}`],
    ['a longer path', `https://fhr.example.test/join/x#t=${TOKEN}`],
    ['no fragment', 'https://fhr.example.test/join'],
    ['a short token', 'https://fhr.example.test/join#t=abc'],
    ['a long token', `https://fhr.example.test/join#t=${TOKEN}x`],
    ['characters outside base64url', `https://fhr.example.test/join#t=${'+'.repeat(43)}`],
    ['plain text', 'hello'],
    ['empty', ''],
  ])('STORY-067 refuses %s', (_name, input) => {
    expect(parse(input)).toBeNull();
  });
});
