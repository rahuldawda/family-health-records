// STORY-108 acceptance (Android), criteria 6, 7, 8, 12 and 14 (S5-A12, qa-lead): the real upload job, then what UP-9 says of its outcome, in both looks. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { SAYS, UNDRAWABLE, drawnOnceChecked, noResults, pictureOnly, savedResult, twoRows, withUndrawable, type Case } from '../../../packages/core/test/helpers/saved-screen-job.ts';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const long = vi.hoisted(() => ({ on: false }));
// criterion 8 only: the reader also returns a row whose range is longer than the database holds; `valueRows` stays the real one
vi.mock('../../../packages/core/src/extraction/values.ts', async (actual) => {
  const real = await actual<typeof import('../../../packages/core/src/extraction/values.ts')>();
  return { ...real, readLayouts: async (...a: Parameters<typeof real.readLayouts>) => { const r = await real.readLayouts(...a); return r && long.on ? { ...r, values: [...r.values, { ...r.values[0]!, ref_range_text: '9'.repeat(201) }] } : r; } };
});
const { by } = await import('./helpers/upload-rn.tsx');
const { UploadSaved } = await import('../src/upload/UploadSaved.tsx');

const IDS = ['read', 'trends', 'waiting', 'no-date', 'none', 'unreadable', 'not-saved', 'not-read', 'pages-unread', 'rows-unread', 'own-copy'] as const;
async function lines(c: Case, look: 'standard' | 'calm'): Promise<[string, string][]> {
  const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><UploadSaved result={(await savedResult(c)) as never} personName="Asha Synthetic" look={look} onDone={() => {}} /></I18nextProvider>).replace(/<!-- -->/g, '');
  return IDS.flatMap((id) => { const found = by(html, `upload-values-${id}`); return found ? [{ id, at: found.at, text: found.text }] : []; }).sort((a, b) => a.at - b.at).map((x): [string, string] => [x.id, x.text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'")]);
}

describe.each(['standard', 'calm'] as const)('STORY-108 the saved screen says what happened (Android, %s)', (look) => {
  // Standard (STORY-132): the number read is not said again, and who may not check reads how many wait; Calm keeps its sentences
  const plain = look === 'standard';
  const read: [string, string][] = plain ? [] : [['read', SAYS.read2]];
  it('STORY-108 AC14 everything read: the number and where the values are', async () => {
    expect(await lines({}, look)).toEqual([...read, ['trends', SAYS.allInTrends2]]);
  });
  it('STORY-108 AC14 the numbers are what the server stored: when it holds both back, none is said to be in Trends', async () => {
    expect(await lines({ pending: (sent) => sent }, look)).toEqual([['waiting', plain ? SAYS.check2 : SAYS.allWait2]]);
  });
  it.each(Object.keys(UNDRAWABLE) as (keyof typeof UNDRAWABLE)[])('STORY-108 AC14 a waiting value with %s: the screen promises Trends only if the chart would draw it', async (kind) => {
    const sent: Parameters<typeof drawnOnceChecked>[0][] = [];
    const said = await lines({ pages: [withUndrawable(kind)], sent: (rows) => sent.push(...rows) }, look);
    const waiting = sent.filter((r) => r.verification_status !== 'auto_accepted');
    expect(waiting, 'the synthetic row waits').toHaveLength(1);
    expect(waiting.some((r) => !drawnOnceChecked(r)), 'and the chart cannot draw it').toBe(true);
    expect(said).toContainEqual(['waiting', plain ? SAYS.check1 : SAYS.waitingMaybe1]);
    expect(said).toContainEqual(['trends', SAYS.someInTrends1]);
  });
  it('STORY-108 AC6 one page cannot be read: the other page is read and the screen says how many were not', async () => {
    expect(await lines({ pages: [twoRows(), pictureOnly(2)] }, look)).toEqual([['waiting', plain ? SAYS.check2 : SAYS.allWait2], ['pages-unread', SAYS.page1], ['own-copy', SAYS.ownCopy]]);
  });
  it('STORY-108 AC7 nothing can be read, which is not the same as no results', async () => {
    expect(await lines({ layoutsFail: true }, look)).toEqual([['unreadable', SAYS.unreadable]]);
    expect(await lines({ pages: [noResults()] }, look)).toEqual([['none', SAYS.none]]);
  });
  it('STORY-108 AC8 a row that does not fit: the others are counted and the screen says some rows were not read', async () => {
    long.on = true;
    try { expect(await lines({}, look)).toEqual([...read, ['trends', SAYS.allInTrends2], ['rows-unread', SAYS.rows], ['own-copy', SAYS.ownCopy]]); } finally { long.on = false; }
  });
  it('STORY-108 AC12 the server refuses the values: not saved, never "no results" and no count', async () => {
    expect(await lines({ refuse: true }, look)).toEqual([['not-saved', SAYS.notSaved]]);
  });
});
