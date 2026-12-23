// STORY-108 acceptance (web), criteria 6, 7, 8, 12 and 14 (S5-A12, qa-lead): the real upload job, then what UP-9 says of its outcome. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { UploadSaved } from '../src/upload/UploadSaved.tsx';
import { SAYS, UNDRAWABLE, drawnOnceChecked, noResults, pictureOnly, savedResult, twoRows, withUndrawable, type Case } from '../../../packages/core/test/helpers/saved-screen-job.ts';

const long = vi.hoisted(() => ({ on: false }));
// criterion 8 only: the reader also returns a row whose range is longer than the database holds; `valueRows` stays the real one
vi.mock('../../../packages/core/src/extraction/values.ts', async (actual) => {
  const real = await actual<typeof import('../../../packages/core/src/extraction/values.ts')>();
  return { ...real, readLayouts: async (...a: Parameters<typeof real.readLayouts>) => { const r = await real.readLayouts(...a); return r && long.on ? { ...r, values: [...r.values, { ...r.values[0]!, ref_range_text: '9'.repeat(201) }] } : r; } };
});

/** Every value line on the screen, in the order shown. */
async function lines(c: Case): Promise<[string, string][]> {
  const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><UploadSaved result={(await savedResult(c)) as never} personName="Asha Synthetic" onDone={() => {}} /></I18nextProvider>).replace(/<!-- -->/g, '');
  return [...html.matchAll(/data-testid="upload-values-([a-z-]+)"[^>]*>([^<]*)</g)].map((m): [string, string] => [m[1]!, m[2]!.replace(/&quot;/g, '"').replace(/&#x27;/g, "'")]);
}

describe('STORY-108 the saved screen says what happened (web)', () => {
  it('STORY-108 AC14 everything read: the number and where the values are', async () => {
    expect(await lines({})).toEqual([['read', SAYS.read2], ['trends', SAYS.allInTrends2]]);
  });
  it('STORY-108 AC14 the numbers are what the server stored: when it holds both back, none is said to be in Trends', async () => {
    expect(await lines({ pending: (sent) => sent })).toEqual([['read', SAYS.read2], ['waiting', SAYS.waiting2]]);
  });
  it.each(Object.keys(UNDRAWABLE) as (keyof typeof UNDRAWABLE)[])('STORY-108 AC14 a waiting value with %s: the screen promises Trends only if the chart would draw it', async (kind) => {
    const sent: Parameters<typeof drawnOnceChecked>[0][] = [];
    const said = await lines({ pages: [withUndrawable(kind)], sent: (rows) => sent.push(...rows) });
    const waiting = sent.filter((r) => r.verification_status !== 'auto_accepted');
    expect(waiting, 'the synthetic row waits').toHaveLength(1);
    expect(waiting.some((r) => !drawnOnceChecked(r)), 'and the chart cannot draw it').toBe(true);
    expect(said).toContainEqual(['waiting', SAYS.waitingMaybe1]);
    expect(said).toContainEqual(['trends', SAYS.someInTrends1]);
  });
  it('STORY-108 AC6 one page cannot be read: the other page is read and the screen says how many were not', async () => {
    expect(await lines({ pages: [twoRows(), pictureOnly(2)] })).toEqual([['read', SAYS.read2], ['trends', SAYS.allInTrends2], ['pages-unread', SAYS.page1], ['own-copy', SAYS.ownCopy]]);
  });
  it('STORY-108 AC7 nothing can be read, which is not the same as no results', async () => {
    expect(await lines({ layoutsFail: true })).toEqual([['unreadable', SAYS.unreadable]]);
    expect(await lines({ pages: [noResults()] })).toEqual([['none', SAYS.none]]);
  });
  it('STORY-108 AC8 a row that does not fit: the others are counted and the screen says some rows were not read', async () => {
    long.on = true;
    try { expect(await lines({})).toEqual([['read', SAYS.read2], ['trends', SAYS.allInTrends2], ['rows-unread', SAYS.rows], ['own-copy', SAYS.ownCopy]]); } finally { long.on = false; }
  });
  it('STORY-108 AC12 the server refuses the values: not saved, never "no results" and no count', async () => {
    expect(await lines({ refuse: true })).toEqual([['not-saved', SAYS.notSaved]]);
  });
});
