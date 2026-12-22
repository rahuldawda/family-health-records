// STORY-090 AC2 (S5-B5, core): when the "Please read" step is needed, and what "Agreed on" shows. Plan: docs/testing/s5/S5-B5.md (DS-1, DS-6, DS-8, DS-11). Contract: docs/design/contracts/S5-B5.md Decision 8.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/disclaimer-ack.ts
//   needsDisclaimerStep(o: { currentVersion: string; acknowledged: readonly string[] | null; localAck: boolean }): boolean
//     `acknowledged` = the text versions of the person's own live `disclaimer` records, or null when they could not be read. `localAck` = Android's local "acknowledged" flag, set only after the server confirmed.
//   agreedOnDate(o: { granted: string | null; queued: { ackedAt: string } | null }): string | null     the ISO date to show after "Agreed on": the server's `granted_at`, else the queued tap time, else null
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONSENT_VERSIONS } from '../src/consent-versions.ts';
import { agreedOnDate, needsDisclaimerStep } from '../src/disclaimer-ack.ts';

const CUR = 'disclaimer-bbbbbbb2';
const need = (acknowledged: readonly string[] | null, localAck = false) => needsDisclaimerStep({ currentVersion: CUR, acknowledged, localAck });

describe('STORY-090 when the step is needed', () => {
  it('STORY-090 no acknowledgement stored: the step is needed', () => expect(need([])).toBe(true));
  it('STORY-090 the current version stored: not needed', () => expect(need([CUR])).toBe(false));
  it('STORY-090 only an older version stored: needed again (a new wording is read again, the old record stays)', () => expect(need(['disclaimer-aaaaaaa1'])).toBe(true));
  it('STORY-090 the older and the current both stored: not needed', () => expect(need(['disclaimer-aaaaaaa1', CUR])).toBe(false));
  it('STORY-090 a record of another kind with the right-looking version does not count', () => expect(need([CONSENT_VERSIONS.privacy_notice])).toBe(true));
  it('STORY-090 the check could not be done (null): the step is shown, never skipped and never blocked', () => {
    expect(need(null)).toBe(true);
    expect(need(null, false)).toBe(true);
  });
  it('STORY-090 the local flag after the server confirmed spares the step when the check cannot be read (Android offline), and only then', () => {
    expect(need(null, true)).toBe(false);
    expect(need([], true)).toBe(true);
    expect(need(['disclaimer-aaaaaaa1'], true)).toBe(true);
  });
  it('STORY-090 the real current version of the build is a published-looking disclaimer version (label and 8 hex digits)', () => {
    const v = (CONSENT_VERSIONS as Record<string, string>).disclaimer;
    expect(v, 'CONSENT_VERSIONS.disclaimer is added with the migration').toMatch(/^disclaimer-[0-9a-f]{8}$/);
  });
});

describe('STORY-090 "Agreed on"', () => {
  it('STORY-090 it shows the server time when the server has the record', () => expect(agreedOnDate({ granted: '2026-12-21T10:00:00Z', queued: { ackedAt: '2026-12-20T09:00:00Z' } })).toBe('2026-12-21T10:00:00Z'));
  it('STORY-090 it shows the queued tap time while the acknowledgement waits to be sent', () => expect(agreedOnDate({ granted: null, queued: { ackedAt: '2026-12-20T09:00:00Z' } })).toBe('2026-12-20T09:00:00Z'));
  it('STORY-090 it shows nothing when neither is known (no placeholder, no error)', () => expect(agreedOnDate({ granted: null, queued: null })).toBeNull());
});

describe('STORY-090 the log code', () => {
  it('STORY-090 the one event the acknowledgement may log, disclaimer.ack, is registered (and no version or id goes with it)', () => {
    const events = (JSON.parse(readFileSync(join(import.meta.dirname, '../src/log-codes.json'), 'utf8')) as { events: string[] }).events;
    expect(events).toContain('disclaimer.ack');
  });
});
