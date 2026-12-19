// STORY-091 AC2 (order and gating of the four pre-sign-in screens, docs/design/mobile/consent.md CN-1..CN-4) and AC3
// (explicit action; "Not now" keeps nothing). The flow is in-memory only: it exposes the accepted text versions for
// redeem-invite and has no persistence of its own.
import { describe, expect, it } from 'vitest';
import { createConsentFlow } from '../src/consent-flow.ts';

const flow = () => createConsentFlow({ textVersions: { privacy_notice: 'privacy-v1', family_visibility: 'family-v1' } });

describe('STORY-091 consent screens', () => {
  it('STORY-091 AC2 the order is what-we-keep, family-visibility, where-data-lives, please-read', () => {
    const f = flow();
    expect(f.step()).toBe('what_we_keep');
    expect(f.next()).toBe(true);
    expect(f.step()).toBe('family_visibility');
    f.setUnderstood(true);
    expect(f.agree()).toBe(true);
    expect(f.step()).toBe('where_data_lives');
    expect(f.next()).toBe(true);
    expect(f.step()).toBe('please_read');
  });

  it('STORY-091 AC3 the family-visibility checkbox starts unticked and "I agree" does nothing until it is ticked', () => {
    const f = flow();
    f.next();
    expect(f.understood()).toBe(false);
    expect(f.agree()).toBe(false);
    expect(f.step()).toBe('family_visibility');
    f.setUnderstood(true);
    f.setUnderstood(false);
    expect(f.agree()).toBe(false);
  });

  it('STORY-091 AC3 the family-visibility screen cannot be skipped with next()', () => {
    const f = flow();
    f.next();
    expect(f.next()).toBe(false);
    expect(f.step()).toBe('family_visibility');
  });

  it('STORY-091 AC3 going back and forward again leaves the checkbox unticked (no pre-ticked box)', () => {
    const f = flow();
    f.next(); f.setUnderstood(true);
    expect(f.back()).toBe(true);
    f.next();
    expect(f.understood()).toBe(false);
  });

  it('STORY-091 AC3 "Not now" on the first or second screen closes the flow and nothing can be read out of it', () => {
    for (const atSecond of [false, true]) {
      const f = flow();
      if (atSecond) { f.next(); f.setUnderstood(true); }
      f.notNow();
      expect(f.step()).toBe('closed');
      expect(f.result()).toBeNull();
      expect(f.understood()).toBe(false);
      expect(f.next()).toBe(false);
    }
  });

  it('STORY-091 AC3 "No, do not join" on the family-visibility screen closes the flow the same way', () => {
    const f = flow();
    f.next(); f.setUnderstood(true);
    f.decline();
    expect(f.step()).toBe('closed');
    expect(f.result()).toBeNull();
  });

  it('STORY-091 AC3 Back does nothing on the first screen', () => {
    expect(flow().back()).toBe(false);
  });

  it('STORY-091 AC4 only after "I understand" on the last screen is a result available, holding the two text versions shown', () => {
    const f = flow();
    f.next(); f.setUnderstood(true); f.agree(); f.next();
    expect(f.result()).toBeNull();
    f.acknowledge();
    expect(f.step()).toBe('done');
    expect(f.result()).toEqual({ privacy_notice: { text_version: 'privacy-v1' }, family_visibility: { text_version: 'family-v1' } });
  });

  it('STORY-091 AC2 acknowledge() is refused anywhere but the last screen', () => {
    const f = flow();
    expect(f.acknowledge()).toBe(false);
    f.next();
    expect(f.acknowledge()).toBe(false);
    expect(f.result()).toBeNull();
  });
});
