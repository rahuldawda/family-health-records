// STORY-065: the shape check of the handover email (the server decides the rest).
import { describe, expect, it } from 'vitest';
import { checkEmail } from '../src/index.ts';

describe('STORY-065 the handover email shape', () => {
  it('STORY-065 empty or blank is "empty"', () => {
    expect(checkEmail('')).toBe('empty');
    expect(checkEmail('   ')).toBe('empty');
  });
  it('STORY-065 no @, no dot after it, a space, or a second @ is "invalid"', () => {
    for (const bad of ['asha', 'asha@gmail', 'asha@.com', 'asha@gmail.', '@gmail.com', 'as ha@gmail.com', 'a@b@c.com']) expect(checkEmail(bad), bad).toBe('invalid');
  });
  it('STORY-065 an ordinary address passes, with spaces around it ignored', () => {
    expect(checkEmail('asha@example.test')).toBeNull();
    expect(checkEmail('  asha.k@mail.example.test ')).toBeNull();
  });
});
