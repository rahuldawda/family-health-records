// STORY-091 AC7, STORY-073 AC3: a version as drawn may wrap after its hyphen, also before a digit; only the drawn text has the zero-width space.
import { describe, expect, it } from 'vitest';
import { CONSENT_VERSIONS, wrappableVersion } from '../src/index.ts';

describe('STORY-091 AC7 wrappableVersion', () => {
  it('STORY-091 AC7 adds a break opportunity after a hyphen that a digit follows, and nothing else', () => {
    expect(wrappableVersion('privacy-8bec595e')).toBe('privacy-\u200b8bec595e');
    expect(wrappableVersion('disclaimer-ca2e694a')).toBe('disclaimer-ca2e694a');
    expect(wrappableVersion('privacy-v1')).toBe('privacy-v1');
    expect(wrappableVersion(CONSENT_VERSIONS.privacy_notice).replaceAll('\u200b', '')).toBe(CONSENT_VERSIONS.privacy_notice);
  });
});
