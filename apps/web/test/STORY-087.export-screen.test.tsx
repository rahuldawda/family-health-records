// STORY-087 CN-6 and SC-6 (web): the export screen's states, in words. Not a protected test: written with the build (react-developer).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ExportScreen, type ExportScreenProps } from '../src/ExportScreen.tsx';

const render = (p: Partial<ExportScreenProps>) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ExportScreen scope="mine" view={{ k: 'idle' }} online onStart={() => {}} onBack={() => {}} {...p} /></I18nextProvider>,
);

describe('STORY-087 CN-6 and SC-6 export screen (web)', () => {
  it('STORY-087 CN-6 idle: the body, the note about reports added for others, and a Download button', () => {
    const html = render({});
    expect(html).toContain('Download my data');
    expect(html).toContain('Reports you added for other people are not in your file');
    expect(html).toMatch(/data-testid="export-start"/);
  });
  it('STORY-087 SC-6 family: Export button and the Last export line', () => {
    expect(render({ scope: 'family', lastExport: '2026-09-12T10:00:00Z' })).toMatch(/Last export: 12 Sep/);
    expect(render({ scope: 'family', lastExport: null })).toContain('You have not exported yet.');
  });
  it('STORY-087 AC6 progress in words and numbers, with the keep-open line, and the button disabled', () => {
    const html = render({ view: { k: 'running', done: 12, total: 200 } });
    expect(html).toContain('Adding report 12 of 200');
    expect(html).toContain('Keep this page open.');
    expect(html).toMatch(/data-testid="export-start"[^>]*disabled|disabled=""[^>]*data-testid="export-start"/);
  });
  it('STORY-087 done: Saved, and where to look; a partial result lists the count and offers Try again', () => {
    expect(render({ view: { k: 'done', files: 3, missing: 0 } })).toContain('Look in your browser');
    const p = render({ view: { k: 'done', files: 2, missing: 1 } });
    expect(p).toContain('1 file could not be added. Try again.');
    expect(p).toMatch(/data-testid="export-retry"/);
  });
  it('STORY-087 offline: Needs a connection and the button is disabled', () => {
    const html = render({ online: false });
    expect(html).toContain('Needs a connection');
    expect(html).toMatch(/disabled/);
  });
  it('STORY-087 SR-17 failure to record the export is said plainly', () => {
    expect(render({ view: { k: 'failed', code: 'log_failed' } })).toContain('was not made');
  });
});
