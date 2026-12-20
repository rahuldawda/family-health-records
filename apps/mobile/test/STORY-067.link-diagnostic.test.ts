// STORY-067 (E2E diagnostic, written by react-developer): the log line names origin, path and reason, and never the token or fragment.
import { describe, expect, it } from 'vitest';
import { describeLink } from '../src/link-diagnostic.ts';

const TOKEN = 'A'.repeat(21) + 'b-_' + 'C'.repeat(19);
const origins = ['http://10.0.2.2:4173'];

describe('STORY-067 link diagnostic line', () => {
  it('STORY-067 an accepted link says ok and shows neither the token nor the fragment', () => {
    const line = describeLink('event', `http://10.0.2.2:4173/join#t=${TOKEN}`, origins);
    expect(line).toBe('link: received kind=event origin=http://10.0.2.2:4173 path=/join parsed=ok');
    expect(line).not.toContain(TOKEN);
  });
  it.each([
    ['https://other.example.test/join#t=' + TOKEN, 'origin_not_allowed'],
    ['http://10.0.2.2:4173/privacy#t=' + TOKEN, 'path_not_join'],
    ['http://10.0.2.2:4173/join', 'no_fragment_token'],
    ['http://10.0.2.2:4173/join?t=' + TOKEN, 'token_in_query_only'],
    ['http://10.0.2.2:4173/join#t=short', 'token_not_43_base64url'],
    ['not a url', 'not_a_url'],
  ])('STORY-067 %s is explained as %s and still hides the token', (url, reason) => {
    const line = describeLink('initial', url, origins);
    expect(line).toContain(`parsed=${reason}`);
    expect(line).not.toContain(TOKEN);
    expect(line).not.toContain('short');
  });
});
