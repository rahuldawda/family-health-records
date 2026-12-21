// STORY-006 AC5 (sizes before and after), AC10 ("Not optimised"), STORY-007 (the removed-pages line), STORY-001 (viewer, too large, refusals), security S5-A6 R7 and R8 (web, S5-A6): the screens of "Add a report" UP-7, UP-9 and the
// refusals, from docs/design/reviews/s5-a6-web-upload.md (test ids B, E, F there; copy comes from packages/i18n/locales/en/upload.json, never from this file, except the number formats the design fixes).
// Components (apps/web/src/upload/ and apps/web/src/home/AddReportFab.tsx; props named here, rendering by the builder):
//   UploadReview({ person: string, result: { kind: 'made_smaller' | 'not_optimised' | 'photo', beforeBytes, afterBytes, keptPages, removedPages }, online, saving, failed, look?: 'standard' | 'calm', onSave, onCancel })
//        ids: upload-made-smaller | upload-not-optimised | upload-photos-as-is (exactly one of the three), upload-removed-pages (only when pages were removed), upload-kept-pages, upload-offline-reason (id="upload-offline-reason", only offline),
//        upload-save (a button that is aria-disabled, never `disabled`, offline and while saving, with aria-describedby pointing at the reason when offline), upload-save-failed (only after a failed save), upload-cancel.
//   UploadSaved({ result: same, look?, onDone }): upload-saved (the h1), upload-removed-pages (again, when pages were removed), upload-chip-not-optimised (only when not optimised), upload-done.
//   UploadRefused({ reason, limitMb?: number, sizeMb?: number, onChooseAnother, onCancel }): role="alert"; upload-refused (the title), upload-refused-body, upload-choose-another, upload-cancel; upload-too-large for the size case.
//   AddReportFab({ canAdd?, onOpen?, look? }) in apps/web/src/home/AddReportFab.tsx: nothing with no props (the Home seam test of S5-0b) and nothing for canAdd false; with canAdd and onOpen one button, test id add-report.
//   UploadNotAllowed({ onBack }): test id not-allowed with upload.notAllowed and a Back; no file input is drawn.
// Sizes (OD-023): main buttons 56 (--size-target-main), text buttons 48 (--size-target), Calm 64 (--size-target-calm). Contract: docs/testing/s5/S5-A6.md. Synthetic people only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { AddReportFab } from '../src/home/AddReportFab.tsx';
import { UploadNotAllowed } from '../src/upload/UploadNotAllowed.tsx';
import { UploadRefused } from '../src/upload/UploadRefused.tsx';
import { UploadReview } from '../src/upload/UploadReview.tsx';
import { UploadSaved } from '../src/upload/UploadSaved.tsx';

const read = (rel: string) => readFileSync(resolve(import.meta.dirname, rel), 'utf8');
const cat = (JSON.parse(read('../../../packages/i18n/locales/en/upload.json')) as { upload: Record<string, unknown> }).upload as Record<string, string> & { refused: Record<string, string> };
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(v[k]));
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const tag = (html: string, id: string) => new RegExp(`<[a-z0-9]+\\b[^>]*data-testid="${id}"[^>]*>`).exec(html)?.[0] ?? null;
const text = (html: string, id: string) => { const m = new RegExp(`data-testid="${id}"[^>]*>([\\s\\S]*?)</(?:div|p|section|span|h1|h2|li|button|a)>`).exec(html); return m ? m[1]!.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() : null; };
const visible = (h: string) => h.replace(/<[^>]+>/g, ' ');
const css = read('../src/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => [...css.matchAll(/([^{}@]+)\{([^}]*)\}/g)].filter((m) => m[1]!.split(',').some((x) => x.trim() === sel)).map((m) => m[2]).join(' ');
const R = (o: Record<string, unknown> = {}) => ({ kind: 'made_smaller', beforeBytes: 4_200_000, afterBytes: 1_100_000, keptPages: 3, removedPages: 2, ...o });
const review = (o: Record<string, unknown> = {}, r: Record<string, unknown> = {}) => render(<UploadReview person="Asha Synthetic" result={R(r) as never} online saving={false} failed={false} onSave={noop} onCancel={noop} {...o} />);

describe('STORY-006 AC5 the card says how big it was and how big it is', () => {
  it('STORY-006 AC5 made smaller: "Made smaller: 4.2 MB to 1.1 MB." (one decimal from 1 MB up; 1 MB is 1,000,000 bytes), and none of the other two lines', () => {
    const html = review(); expect(text(html, 'upload-made-smaller')).toBe(fmt(cat.madeSmaller!, { before: fmt(cat.sizeMb!, { n: '4.2' }), after: fmt(cat.sizeMb!, { n: '1.1' }) }));
    expect(tag(html, 'upload-not-optimised')).toBeNull(); expect(tag(html, 'upload-photos-as-is')).toBeNull();
  });
  it('STORY-006 AC5 under 1 MB the numbers are whole KB: "Made smaller: 820 KB to 310 KB."', () => {
    expect(text(review({}, { beforeBytes: 820_000, afterBytes: 310_000 }), 'upload-made-smaller')).toBe(fmt(cat.madeSmaller!, { before: fmt(cat.sizeKb!, { n: '820' }), after: fmt(cat.sizeKb!, { n: '310' }) }));
  });
  it('STORY-006 AC5 from 4.2 MB to 1.1 MB at exactly 1,000,000 bytes a MB: 1,000,000 is "1.0 MB"', () => {
    expect(text(review({}, { beforeBytes: 2_000_000, afterBytes: 1_000_000 }), 'upload-made-smaller')).toBe(fmt(cat.madeSmaller!, { before: fmt(cat.sizeMb!, { n: '2.0' }), after: fmt(cat.sizeMb!, { n: '1.0' }) }));
  });
  it('STORY-006 AC5 when both sizes round to the same text, two decimals tell them apart', () => {
    expect(text(review({}, { beforeBytes: 1_049_000, afterBytes: 1_041_000 }), 'upload-made-smaller')).toBe(fmt(cat.madeSmaller!, { before: fmt(cat.sizeMb!, { n: '1.05' }), after: fmt(cat.sizeMb!, { n: '1.04' }) }));
  });
  it('STORY-006 AC10 not made smaller: the neutral line "It will be saved as it was. We could not make this file smaller." and no sizes line', () => {
    const html = review({}, { kind: 'not_optimised', removedPages: 0 }); expect(text(html, 'upload-not-optimised')).toBe(cat.notOptimised); expect(tag(html, 'upload-made-smaller')).toBeNull(); expect(tag(html, 'upload-photos-as-is')).toBeNull();
    expect(html).not.toMatch(/role="alert"/);
  });
  it('STORY-006 AC5 a photo: "Saved at its original size.", no removed line, no error', () => {
    const html = review({}, { kind: 'photo', removedPages: 0, keptPages: 1 }); expect(text(html, 'upload-photos-as-is')).toBe(cat.photosAsIs); expect(tag(html, 'upload-removed-pages')).toBeNull(); expect(tag(html, 'upload-made-smaller')).toBeNull(); expect(html).not.toMatch(/role="alert"/);
  });
});

describe('STORY-007 the removed-pages sentence is the same everywhere and only when pages were removed', () => {
  it.each([[2, fmt(cat.removedPages_other!, { count: 2 })], [1, cat.removedPages_one!], [5, fmt(cat.removedPages_other!, { count: 5 })]])('STORY-007 %i removed: "%s" then the kept pages', (n, line) => {
    const html = review({}, { removedPages: n }); expect(text(html, 'upload-removed-pages')).toBe(line); expect(text(html, 'upload-kept-pages')).toBe(fmt(cat.readyPages_other!, { count: 3 })); expect(html.indexOf('upload-removed-pages')).toBeLessThan(html.indexOf('upload-kept-pages'));
  });
  it('STORY-007 one kept page uses the singular, and no removed line at all with nothing removed', () => {
    const html = review({}, { removedPages: 0, keptPages: 1 }); expect(tag(html, 'upload-removed-pages')).toBeNull(); expect(text(html, 'upload-kept-pages')).toBe(fmt(cat.readyPages_one!, { count: 1 }));
  });
  it('STORY-007 there is no preview and no "Keep this page" in this slice (open question Q1: the count line only)', () => {
    const html = review({}, { removedPages: 2 }); expect(html).not.toMatch(/Keep this page|Show removed pages|data-testid="upload-removed-preview"/); expect(html).not.toContain('<img');
  });
});

describe('STORY-006 UP-7 Save, offline and failure', () => {
  it('STORY-006 online: "Save report" is the main button, live, 56 high from the token, and no offline reason', () => {
    const html = review(); const b = tag(html, 'upload-save')!; expect(b).toMatch(/^<button\b/); expect(b).not.toMatch(/aria-disabled="true"|\bdisabled\b/); expect(tag(html, 'upload-offline-reason')).toBeNull();
    expect(rule('.upload-save')).toMatch(/min-height\s*:\s*var\(--size-target-main\)/);
  });
  it('STORY-006 offline: Save stays focusable but aria-disabled, tied to the reason "Needs a connection to save. Keep this page open." that sits right above it', () => {
    const html = review({ online: false }); const b = tag(html, 'upload-save')!; expect(b).toMatch(/aria-disabled="true"/); expect(b).not.toMatch(/\sdisabled(=|\s|>)/); expect(b).toMatch(/aria-describedby="upload-offline-reason"/);
    expect(tag(html, 'upload-offline-reason')).toMatch(/id="upload-offline-reason"/); expect(text(html, 'upload-offline-reason')).toBe(cat.offlineSave); expect(html.indexOf('upload-offline-reason')).toBeLessThan(html.indexOf('data-testid="upload-save"'));
  });
  it('STORY-006 while saving a second tap does nothing: aria-disabled and busy, and no half-saved text', () => {
    const b = tag(review({ saving: true }), 'upload-save')!; expect(b).toMatch(/aria-disabled="true"/); expect(b).toMatch(/aria-busy="true"/);
  });
  it('STORY-006 a failed save says "We could not save this. Nothing was added. Try again." and Save is live again; the typed choices (the person) stay', () => {
    const html = review({ failed: true }); expect(text(html, 'upload-save-failed')).toBe(cat.saveFailed); expect(tag(html, 'upload-save')).not.toMatch(/aria-disabled="true"/); expect(html).toContain('Asha Synthetic'); expect(review()).not.toContain('upload-save-failed');
  });
  it('STORY-006 every control has a name and the text buttons are at least 48 high, Calm 64', () => {
    for (const b of review().matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect((b[2]!.replace(/<[^>]+>/g, '').trim() + (/aria-label="([^"]*)"/.exec(b[1]!)?.[1] ?? '')).length).toBeGreaterThan(0);
    expect(rule('.upload-text-button')).toMatch(/min-height\s*:\s*var\(--size-target\)/); for (const sel of ['.upload-save--calm', '.upload-text-button--calm']) expect(rule(sel), sel).toMatch(/min-height\s*:\s*var\(--size-target-calm\)/);
    expect(tag(review({ look: 'calm' }), 'upload-save')).toMatch(/upload-save--calm/);
  });
  it('STORY-006 the review shows the sizes and counts only: no file name, no hash, no object key', () => {
    expect(review()).not.toMatch(/\.pdf|sha256|[0-9a-f]{32}|object/i);
  });
});

describe('STORY-006 UP-9 Saved', () => {
  const saved = (r: Record<string, unknown> = {}) => render(<UploadSaved result={R(r) as never} onDone={noop} />);
  it('STORY-006 an h1 "Saved", the removed line again when pages were removed, the button Done, no chip', () => {
    const html = saved(); expect(tag(html, 'upload-saved')).toMatch(/^<h1\b/); expect(text(html, 'upload-removed-pages')).toBe(fmt(cat.removedPages_other!, { count: 2 })); expect(tag(html, 'upload-done')).not.toBeNull(); expect(tag(html, 'upload-chip-not-optimised')).toBeNull();
  });
  it('STORY-006 AC10 a document that was not made smaller carries the chip "Not optimised": a word with an icon, neutral, not an error', () => {
    const html = saved({ kind: 'not_optimised', removedPages: 0 }); expect(text(html, 'upload-chip-not-optimised')).toBe(cat.notOptimisedChip); expect(html).not.toMatch(/role="alert"/);
  });
  it('STORY-006 nothing removed: no removed line after saving either', () => { expect(tag(saved({ removedPages: 0 }), 'upload-removed-pages')).toBeNull(); });
});

describe('STORY-006 R8 and design B a refused file: a fixed message per reason, never the reason code, never the file', () => {
  const refused = (reason: string, o: Record<string, unknown> = {}) => render(<UploadRefused reason={reason as never} onChooseAnother={noop} onCancel={noop} {...o} />);
  it.each(['verification_failed', 'bad_pages', 'too_many_objects', 'unreadable'])('STORY-006 B5 %s shows "We could not open this file" and does not say the file is dangerous', (reason) => {
    const html = refused(reason); expect(text(html, 'upload-refused-body')).toBe(cat.refused.cannotOpen); expect(visible(html)).not.toMatch(/safe|dangerous|virus|malicious|verification_failed|bad_pages|too_many_objects/i);
  });
  it.each(['encrypted', 'too_many_pages', 'timeout'])('STORY-006 B5 %s keeps its own words', (reason) => { expect(text(refused(reason), 'upload-refused-body')).toBe(cat.refused[reason]); });
  it('STORY-001 AC4 a file of another type, and a HEIC photo, each have their own plain message', () => {
    expect(text(refused('unsupported_type'), 'upload-refused-body')).toBe(cat.unsupportedType); expect(text(refused('heic'), 'upload-refused-body')).toBe(cat.heic);
  });
  it('STORY-006 B5 the title is "This file cannot be added.", the alert role, a main "Choose another file" and a "Cancel"', () => {
    const html = refused('encrypted'); expect(tag(html, 'upload-refused')).toMatch(/data-reason="encrypted"/); expect(text(html, 'upload-refused')).toBe(cat.refusedTitle); expect(html).toMatch(/role="alert"/); expect(tag(html, 'upload-choose-another')).toMatch(/^<button\b/); expect(tag(html, 'upload-cancel')).toMatch(/^<button\b/);
    expect(html.indexOf('upload-choose-another')).toBeLessThan(html.indexOf('upload-cancel')); expect(rule('.upload-choose-another')).toMatch(/min-height\s*:\s*var\(--size-target-main\)/);
  });
  it('STORY-006 A-3 too large: with the numbers the limit and the size in MB; with no numbers (the cap is provisional, team lead Q2) the title and the number-free body', () => {
    const html = refused('too_large', { limitMb: 64, sizeMb: 70.5 }); expect(text(html, 'upload-refused')).toBe(cat.tooLargeTitle); expect(text(html, 'upload-refused-body')).toBe(fmt(cat.tooLargeBody!, { limit: 64, size: 70.5 }));
    const bare = refused('too_large'); expect(text(bare, 'upload-refused')).toBe(cat.tooLargeTitle); expect(text(bare, 'upload-refused-body')).toBe(cat.tooLargeBodyNoLimit); expect(visible(bare)).not.toMatch(/\d+ MB/); expect(tag(html, 'upload-too-large')).not.toBeNull(); expect(tag(bare, 'upload-too-large')).not.toBeNull(); expect(tag(refused('encrypted'), 'upload-too-large')).toBeNull();
  });
  it('STORY-006 an unknown reason is still a fixed message, never a thrown error and never the code', () => {
    const html = refused('something_else'); expect(text(html, 'upload-refused-body')).toBe(cat.refused.cannotOpen); expect(visible(html)).not.toContain('something_else');
  });
});

describe('STORY-001 who sees the way in', () => {
  it('STORY-001 the Home seam: no props, nothing; a viewer (canAdd false), nothing at all: not greyed, not drawn', () => {
    expect(render(<AddReportFab />)).toBe(''); expect(render(<AddReportFab canAdd={false} onOpen={noop} />)).toBe('');
  });
  it('STORY-001 an owner, caregiver or member (canAdd) gets one "Add a report" button with the test id add-report, in Standard and Calm', () => {
    for (const look of ['standard', 'calm'] as const) { const html = render(<AddReportFab canAdd onOpen={noop} look={look} />); expect(html.split('data-testid="add-report"').length - 1).toBe(1); expect(text(html, 'add-report')).toBe(cat.open); }
  });
  it('STORY-001 a viewer who opens a typed address meets the notice with Back, and no file input', () => {
    const html = render(<UploadNotAllowed onBack={noop} />); expect(text(html, 'not-allowed')).toContain(cat.notAllowed); expect(html).not.toMatch(/type="file"/); expect(html).toMatch(/<button\b/);
  });
});
