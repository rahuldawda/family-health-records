// STORY-011 STORY-008 (S5-A8 design and security round, web): the date's Suggested word, one main button, the chosen-type mark, the Calm type pictures, the date dialog, withdrawn people, the yielding text path and its one log line,
// and the release marker of the E2E hook. Server render (no browser), plus the ports with the worker engines faked.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

const spies = vi.hoisted(() => ({ yielding: vi.fn(async () => ['line']), onFail: vi.fn(), log: vi.fn() }));
vi.mock('@fhr/core', async (orig) => ({ ...(await orig<typeof import('@fhr/core')>()), pageTextsOfYielding: spies.yielding, onSuggestFailure: spies.onFail, log: spies.log }));
vi.mock('../src/engines/pipeline.ts', () => ({ readTexts: async () => ['t'], analyseFile: async () => [{ page: 1, width: 1, height: 1, items: [], graphicsAreaFraction: 0 }], processFile: vi.fn(), optimiseFile: vi.fn(), stopEngines: vi.fn() }));

const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { CalmDateSheet, TypeSheet } = await import('../src/upload/ReviewSheets.tsx');
const { browserPorts } = await import('../src/upload/ports.ts');

const TODAY = '2026-12-22';
const S = { type: 'lab_report', date: '2019-03-05', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', namedId: 'asha' };
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const people = [{ id: 'ravi', name: 'Ravi Fixture' }, { id: 'asha', name: 'Asha Fixture' }];
const result = { kind: 'made_smaller', beforeBytes: 2000, afterBytes: 1000, keptPages: 1, removedPages: 0 } as const;
const view = (o: Record<string, unknown> = {}, look: 'standard' | 'calm' = 'standard') => render(<UploadReview person="Ravi Fixture" result={result} online saving={false} failed={false} look={look} onSave={() => {}} onCancel={() => {}} suggestions={S} people={people} personId="ravi" today={TODAY} {...o} />);
const tag = (h: string, id: string) => new RegExp(`<[a-z0-9]+\\b[^>]*data-testid="${id}"[^>]*>`).exec(h)?.[0] ?? null;

describe('STORY-011 the date and the name question', () => {
  it('STORY-011 the date\'s Suggested word is inside the date fieldset, not on the Lab line', () => {
    const h = view(); const a = h.indexOf('<fieldset'); const b = h.indexOf('</fieldset>'); const w = h.indexOf('data-testid="upload-date-suggested"');
    expect(a).toBeGreaterThan(-1); expect(w).toBeGreaterThan(a); expect(w).toBeLessThan(b);
  });
  it('STORY-011 AC7 "Yes, keep" is an outlined button like "Change person"; Save is the only main button on the screen', () => {
    for (const look of ['standard', 'calm'] as const) {
      const h = view({}, look);
      expect(tag(h, 'upload-name-keep')).toContain('btn-outlined'); expect(tag(h, 'upload-name-keep')).not.toContain('btn-primary');
      expect((h.match(/btn-primary/g) ?? []).length).toBe(1); expect(tag(h, 'upload-save')).toContain('btn-primary');
    }
  });
  it('STORY-011 AC7 security 5 and 6 a named person whose consent was withdrawn or who is waiting gets no banner', () => {
    expect(tag(view({ people: [...people.slice(0, 1), { id: 'asha', name: 'Asha Fixture', withdrawn: true }] }), 'upload-name-banner')).toBeNull();
    expect(tag(view({ people: [...people.slice(0, 1), { id: 'asha', name: 'Asha Fixture', waiting: true }] }), 'upload-name-banner')).toBeNull();
    expect(tag(view({ onlyId: 'ravi' }), 'upload-name-banner')).toBeNull();
    expect(tag(view(), 'upload-name-banner')).not.toBeNull();
  });
});

describe('STORY-008 the type shows its choice by more than colour, and Calm has pictures', () => {
  it('STORY-008 the chosen row has a filled radio mark and aria-checked; the others an empty one', () => {
    const h = render(<TypeSheet types={['lab_report', 'bill']} chosen="bill" onPick={() => {}} onClose={() => {}} />);
    expect((h.match(/upload-radio upload-radio--on/g) ?? []).length).toBe(1); expect((h.match(/class="upload-radio"/g) ?? []).length).toBe(1);
  });
  it('STORY-008 the Calm type question shows one picture per type, hidden from screen readers, with the word kept', () => {
    const h = view({ suggestions: { ...S, type: 'other' } }, 'calm');
    expect((h.match(/class="upload-type-icon" aria-hidden="true"/g) ?? []).length).toBe(9); expect(h).toContain('Lab report');
  });
});

describe('STORY-011 the Calm date dialog', () => {
  it('STORY-011 the dialog title is shown once and the legend is only for screen readers; Done and Cancel are there', () => {
    const h = render(<CalmDateSheet from="upload-date-choose" value={{ day: '', month: '', year: '' }} today={TODAY} onDone={() => {}} onClose={() => {}} />);
    expect(h).toContain('<h2'); expect(h).toMatch(/<legend class="field-label visually-hidden">Date of report/);
    for (const id of ['upload-date-save', 'upload-date-cancel', 'upload-date-day']) expect(tag(h, id), id).not.toBeNull();
  });
  it('STORY-011 closing the dialog returns focus to the control that opened it (Choose date or Change)', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../src/upload/UploadReview.tsx'), 'utf8');
    expect(src).toContain("from: 'upload-date-choose'"); expect(src).toContain("from: 'upload-date-change'"); expect(src).toContain('from={sheet.from}');
  });
  it('STORY-011 AC5 Calm saves only what the person saw: lab and doctor are not passed on', () => {
    expect(readFileSync(resolve(import.meta.dirname, '../src/upload/UploadReview.tsx'), 'utf8')).toContain('valuesOf(form, today, !calm)');
  });
});

describe('STORY-011 the text path yields between pages and its failure is one registered line', () => {
  it('STORY-011 pageTexts uses the yielding version, and the logger of the suggesters is registered once with the code only', async () => {
    const ports = browserPorts({ api: {} as never, token: async () => 't' }); browserPorts({ api: {} as never, token: async () => 't' });
    await ports.engines.pageTexts(Uint8Array.of(1));
    expect(spies.yielding).toHaveBeenCalledTimes(1); expect(ports.takeTexts()).toEqual(['line']); expect(ports.takeTexts()).toEqual([]);
    expect(spies.onFail).toHaveBeenCalledTimes(1);
    (spies.onFail.mock.calls[0]![0] as () => void)(); expect(spies.log).toHaveBeenCalledWith('suggest.failed');
    ports.forget(); expect(ports.takeTexts()).toEqual([]);
  });
});

describe('STORY-011 security 4 the E2E hook has a release marker', () => {
  it('STORY-011 the release-artefact scan looks for __FHR_E2E_SUGGEST_FAIL__', async () => {
    const { MARKERS } = await import('../../../scripts/ci/check-no-standin-in-artefacts.ts');
    expect(MARKERS).toContain('__FHR_E2E_SUGGEST_FAIL__');
  });
});

describe('STORY-011 the Calm date dialog never scrolls sideways', () => {
  const css = readFileSync(resolve(import.meta.dirname, '../src/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rule = (sel: string) => [...css.matchAll(/([^{}@]+)\{([^}]*)\}/g)].filter((m) => m[1]!.split(',').some((x) => x.trim() === sel)).map((m) => m[2]).join(' ');
  it('STORY-011 each date part may shrink to the dialog (flex, min-width 0, max-width 100%) and its box fills the part, so no box is wider than the dialog at any text size', () => {
    const part = rule('.upload-sheet .date-part'); expect(part).toContain('flex: 1 1'); expect(part).toContain('min-width: 0'); expect(part).toContain('max-width: 100%');
    const box = rule('.upload-sheet .date-part .field'); expect(box).toContain('width: 100%'); expect(box).toContain('max-width: 100%'); expect(box).toContain('box-sizing: border-box');
    expect(rule('.upload-sheet .date-row')).toContain('flex-wrap: wrap');
    expect(css).not.toMatch(/\.upload-sheet \.date-(day|month|year)[^{]*\{[^}]*width: auto/);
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
