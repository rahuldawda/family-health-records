// Unit: dates and numbers go through Intl with en-IN for English (ADR-007 item 5).
import { describe, expect, it } from 'vitest';
import { createI18n } from '../src/index.ts';

describe('STORY-093 AC4 locale formatters', () => {
  const en = createI18n({ locale: 'en' });

  it('STORY-093 AC4 formatDate renders 19 Dec 2026 for a Date in local time', () => {
    expect(en.formatDate(new Date(2026, 11, 19, 15, 30))).toBe('19 Dec 2026');
  });

  it('STORY-093 AC4 formatDate renders a date-only string "2026-12-19" as 19 Dec 2026 without a timezone shift', () => {
    const original = process.env.TZ;
    try {
      for (const tz of ['Asia/Kolkata', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
        process.env.TZ = tz;
        expect(createI18n({ locale: 'en' }).formatDate('2026-12-19'), tz).toBe('19 Dec 2026');
      }
    } finally { if (original === undefined) delete process.env.TZ; else process.env.TZ = original; }
  });

  it('STORY-093 AC4 formatDate gives the same text for en, en-IN and the pseudo-locale en-XA (dates are not pseudo-localised)', () => {
    for (const locale of ['en', 'en-IN', 'en-XA']) expect(createI18n({ locale }).formatDate('2026-12-19'), locale).toBe('19 Dec 2026');
  });

  it('STORY-093 AC4 formatNumber uses Indian digit grouping for English (en-IN): 12,34,567.891', () => {
    expect(en.formatNumber(1234567.891)).toBe('12,34,567.891');
  });

  it('STORY-093 AC4 formatNumber keeps the precision it is asked for, so a lab value 5.20 stays "5.20"', () => {
    expect(en.formatNumber(5.2, { minimumFractionDigits: 2, maximumFractionDigits: 2 })).toBe('5.20');
    expect(en.formatNumber(190)).toBe('190');
  });

  it('STORY-093 AC4 the formatters are exposed on the instance and do not depend on process locale or LANG', () => {
    const original = process.env.LANG;
    try {
      process.env.LANG = 'de_DE.UTF-8';
      expect(createI18n({ locale: 'en' }).formatNumber(1234567.5)).toBe('12,34,567.5');
    } finally { if (original === undefined) delete process.env.LANG; else process.env.LANG = original; }
  });
});
