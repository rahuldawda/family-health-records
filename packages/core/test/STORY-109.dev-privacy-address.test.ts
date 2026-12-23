import { describe, expect, it } from 'vitest';
import { privacyContact } from '../src/privacy-contact.ts';

describe('STORY-109 the address in the mail link', () => {
  it.each([
    ['a.person@example.invalid', 'mailto:a.person@example.invalid'],
    ['"a@b"@example.invalid', 'mailto:%22a%40b%22@example.invalid'],
    ['x@example.invalid?subject=hi&body=there', 'mailto:x@example.invalid%3Fsubject%3Dhi%26body%3Dthere'],
    ['no-at-sign', 'mailto:no-at-sign'],
  ])('STORY-109 %s: everything but the last @ is encoded, so nothing in it can add a subject or a body', (email, mailto) => {
    expect(privacyContact('Test Person', email)?.mailto).toBe(mailto);
  });
});
