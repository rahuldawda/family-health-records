// STORY-006 and STORY-001 (web, S5-A6 design review, non-protected): the first focus of UP-1 is the first row, the refusal page has its own h1, and UP-9 says when the values were not read.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { UploadDialog } from '../src/upload/UploadDialog.tsx';
import { UploadRefused } from '../src/upload/UploadRefused.tsx';
import { UploadSaved } from '../src/upload/UploadSaved.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const R = (o: Record<string, unknown> = {}) => ({ kind: 'made_smaller', beforeBytes: 4_200_000, afterBytes: 1_100_000, keptPages: 3, removedPages: 0, ...o });

describe('STORY-006 UP-1 first focus is the first row', () => {
  it('STORY-006 focus on open: the hidden file input comes after every row and button in the dialog, so showModal cannot start on it, and the first row is the autofocus one', () => {
    const html = render(<UploadDialog onFile={noop} onClose={noop} />);
    const row = html.indexOf('data-testid="upload-choose-file"'); const photos = html.indexOf('data-testid="upload-choose-photos"'); const close = html.indexOf('data-testid="upload-dialog-close"'); const input = html.indexOf('type="file"');
    expect(row).toBeGreaterThan(-1); expect(row).toBeLessThan(photos); expect(photos).toBeLessThan(input); expect(close).toBeLessThan(input);
    expect(/<button[^>]*data-testid="upload-choose-file"[^>]*>/.exec(html)![0]).toMatch(/autofocus/i);
  });
});

describe('STORY-006 the refusal page has an h1', () => {
  it('STORY-006 the title is the page h1 with its test id and reason, and the words are in an alert', () => {
    const html = render(<UploadRefused reason="encrypted" onChooseAnother={noop} onCancel={noop} />);
    expect(/<h1[^>]*data-testid="upload-refused"[^>]*>/.exec(html)![0]).toMatch(/data-reason="encrypted"/); expect(html).toMatch(/role="alert"/); expect(html).not.toMatch(/<h2/);
  });
});

describe('STORY-006 UP-9 and the values (addendum A-5)', () => {
  it('STORY-006 a photo, or a PDF with no text layer, says the app did not read values from it', () => {
    for (const r of [R({ kind: 'photo' }), R({ hasText: false })]) expect(render(<UploadSaved result={r as never} onDone={noop} />)).toContain('The app did not read values from this file. If it has test results, check them on your own copy.');
  });
  it('STORY-006 a PDF with text says nothing about values yet (the counts come with S5-A11), and never "0 values"', () => {
    const html = render(<UploadSaved result={R({ hasText: true }) as never} onDone={noop} />); expect(html).not.toContain('upload-values-not-read'); expect(html).not.toMatch(/0 values/);
  });
});
