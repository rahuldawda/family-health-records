// STORY-007 AC7 (OD-041): the app removes blank pages only, so the sentences say "blank" and nothing about graph or summary pages.
import { describe, expect, it } from 'vitest';
import reports from '../locales/en/reports.json' with { type: 'json' };
import upload from '../locales/en/upload.json' with { type: 'json' };

const find = (o: unknown, key: string): string | undefined => {
  if (typeof o !== 'object' || o === null) return undefined;
  const r = o as Record<string, unknown>;
  if (typeof r[key] === 'string') return r[key];
  for (const v of Object.values(r)) { const f = find(v, key); if (f !== undefined) return f; }
  return undefined;
};

describe('STORY-007 AC7 the removed-pages sentences', () => {
  it('STORY-007 AC7 on the check screen', () => {
    expect(find(upload, 'removedPages_one')).toBe('1 page removed (a blank page).');
    expect(find(upload, 'removedPages_other')).toBe('{{count}} pages removed (blank pages).');
  });
  it('STORY-007 AC7 on a saved report', () => {
    expect(find(reports, 'removed_one')).toBe('1 page was removed when this was saved (a blank page)');
    expect(find(reports, 'removed_other')).toBe('{{count}} pages were removed when this was saved (blank pages)');
  });
});
