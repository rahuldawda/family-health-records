// STORY-011 STORY-008 (S5-A8 design and security round, Android): withdrawn people, the Calm pictures, the date sheet (one title, the format hint above the field), the yielding text path and its one log line.
// Server render with the shared react-native stub; the ports with fake engines.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

const spies = vi.hoisted(() => ({ yielding: vi.fn(async () => ['line']), onFail: vi.fn(), log: vi.fn() }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
vi.mock('@fhr/core', async (orig) => ({ ...(await orig<typeof import('@fhr/core')>()), pageTextsOfYielding: spies.yielding, onSuggestFailure: spies.onFail, log: spies.log }));

const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { CalmDateSheet } = await import('../src/upload/ReviewParts.tsx');
const { phoneUpload } = await import('../src/upload/ports.ts');

const TODAY = '2026-12-22';
const S = { type: 'other', date: '2019-03-05', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', namedId: 'asha' };
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const people = [{ id: 'ravi', name: 'Ravi Fixture' }, { id: 'asha', name: 'Asha Fixture' }];
const result = { kind: 'made_smaller', beforeBytes: 2000, afterBytes: 1000, keptPages: 1, removedPages: 0 } as const;
const view = (o: Record<string, unknown> = {}, look: 'standard' | 'calm' = 'calm') => render(<UploadReview person="Ravi Fixture" result={result} online saving={false} failed={false} look={look} onSave={() => {}} onCancel={() => {}} suggestions={S} people={people} personId="ravi" today={TODAY} {...o} />);

describe('STORY-011 AC7 security 5 and 6 who may be named', () => {
  it('STORY-011 AC7 a withdrawn or waiting person gets no banner; for a member only their own profile counts', () => {
    expect(view({ people: [people[0], { id: 'asha', name: 'Asha Fixture', withdrawn: true }] })).not.toContain('upload-name-banner');
    expect(view({ people: [people[0], { id: 'asha', name: 'Asha Fixture', waiting: true }] })).not.toContain('upload-name-banner');
    expect(view({ onlyId: 'ravi' })).not.toContain('upload-name-banner');
    expect(view()).toContain('upload-name-banner');
  });
});

describe('STORY-008 the Calm type question has a picture and a mark for each type', () => {
  it('STORY-008 nine rows, each a radio with the word, one checked (Other), and the nine pictures', () => {
    const h = view();
    expect((h.match(/data-testid="upload-type-option-/g) ?? []).length).toBe(9);
    expect((h.match(/role="radio"/g) ?? []).length).toBe(9); expect((h.match(/aria-checked="true"/g) ?? []).length).toBe(1);
    for (const g of ['⚗', '℞', '◎', '⇥', '✎', '✚', '₹', '⛨', '…']) expect(h, g).toContain(g);
  });
});

describe('STORY-011 the typed date sheet', () => {
  it('STORY-011 the title is not repeated: "Date of report" is the field label once; the format hint comes before the field and uses a separator the number pad has', () => {
    const h = render(<CalmDateSheet raw="" issueOf={() => null} onDone={() => {}} onClose={() => {}} />);
    expect((h.match(/>Date of report</g) ?? []).length).toBe(1);
    expect(h.indexOf('For example 5.3.2019')).toBeGreaterThan(-1); expect(h.indexOf('For example 5.3.2019')).toBeLessThan(h.indexOf('data-testid="upload-date"'));
  });
});

describe('STORY-011 the text path yields between pages and its failure is one registered line', () => {
  it('STORY-011 pageTexts uses the yielding version, and the suggesters\' logger is registered once with the code only', async () => {
    const mk = () => phoneUpload({
      api: {} as never, token: async () => 't',
      engines: { prepare: async () => ({ ok: true, bytes: Uint8Array.of(1), pageCount: 1 }), positioned: async () => [{ page: 1, width: 1, height: 1, items: [{ text: 'Hb', x: 0, y: 0, w: 1, h: 1 }] }] },
      writeTemp: async () => ({ path: '/tmp/e', remove: async () => {} }), digest: async () => 'ab', put: async () => true,
    });
    const up = mk(); mk();
    await up.ports.engines.pageTexts(Uint8Array.of(1));
    expect(spies.yielding).toHaveBeenCalledTimes(1); expect(up.takeTexts()).toEqual(['line']); expect(up.takeTexts()).toEqual([]);
    expect(spies.onFail).toHaveBeenCalledTimes(1);
    (spies.onFail.mock.calls[0]![0] as () => void)(); expect(spies.log).toHaveBeenCalledWith('suggest.failed');
  });
  it('STORY-011 AC5 Calm saves only what the person saw: lab and doctor are not passed on', async () => {
    const { readFileSync } = await import('node:fs'); const { resolve } = await import('node:path');
    expect(readFileSync(resolve(import.meta.dirname, '../src/upload/UploadReview.tsx'), 'utf8')).toContain('valuesOf(form, today, !calm)');
  });
});

describe('STORY-011 AC7 the upload host asks for the withdrawn list and uses the closed pool', () => {
  it('STORY-011 AC7 the host loads the family through loadUploadFamily (withdrawn people marked, pool closed when the list cannot be read) and takes its people and the compared ids from uploadPool; it never builds the family itself', async () => {
    const { readFileSync: read } = await import('node:fs'); const { resolve: res } = await import('node:path');
    const src = read(res(import.meta.dirname, '../src/upload/UploadHost.tsx'), 'utf8');
    expect(src).toContain('loadUploadFamily(api, t0)'); expect(src).toContain('uploadPool(loaded)'); expect(src).toContain('pool.allowedIds');
    expect(src).not.toContain('buildFamily'); expect(src).not.toContain('loadFamilyRows');
  });
});

describe('STORY-011 AC6 typing a date never crashes the screen', () => {
  it('STORY-011 AC6 a half-typed or impossible date gives no words instead of throwing; the old call threw on it (the error screen seen on Android after "Enter" in the date field)', async () => {
    const { dateWords } = await import('../src/upload/ReviewParts.tsx');
    const { formatDate } = await import('@fhr/i18n');
    const { valuesOf, initialForm } = await import('@fhr/core');
    expect(() => formatDate('')).toThrow();
    for (const d of [{ day: '1', month: '', year: '' }, { day: '15', month: '3', year: '' }, { day: '31', month: '2', year: '2026' }, { day: '', month: '', year: '' }]) {
      const f = { ...initialForm('ravi', S, TODAY), date: d, keptNamed: true };
      expect(() => dateWords(valuesOf(f, TODAY).docDate), JSON.stringify(d)).not.toThrow(); expect(dateWords(valuesOf(f, TODAY).docDate)).toBe('');
    }
    expect(dateWords('2026-03-15')).toBe('15 Mar 2026'); expect(dateWords(null)).toBe('');
  });
  it('STORY-011 AC6 the screen renders in Standard and Calm with a date that is only partly there', () => {
    for (const look of ['standard', 'calm'] as const) expect(() => view({ suggestions: { ...S, date: null } }, look)).not.toThrow();
  });
});
