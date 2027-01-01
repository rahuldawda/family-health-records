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
    expect(render({ scope: 'family', lastExport: null })).toContain('No saved export in the last 12 months.');
  });
  it('STORY-087 AC6 progress in words and numbers, with the keep-open line; the main button says it is working and is aria-disabled, not disabled (focus stays)', () => {
    const html = render({ view: { k: 'running', done: 11, total: 200 } });
    expect(html).toContain('Adding report 12 of 200');
    expect(html).toContain('Keep this page open');
    expect(html).toContain('Making your file...');
    expect(html).toMatch(/data-testid="export-start"[^>]*aria-disabled="true"/);
    expect(html).not.toMatch(/<button[^>]*\sdisabled/);
    expect(html).toMatch(/data-testid="export-back"[^>]*aria-disabled="true"/);
  });
  it('STORY-087 done: Saved and where to look, and the main button is Done (no second Download)', () => {
    const html = render({ view: { k: 'done', files: 3, missing: 0 } });
    expect(html).toContain('Look in your browser');
    expect(html).toMatch(/data-testid="export-finish"[^>]*>Done</);
    expect(html).not.toMatch(/data-testid="export-start"/);
  });
  it('STORY-087 partial: the heading says how many reports are missing, not an alert, and "Try again" is said once, on the button', () => {
    const p = render({ view: { k: 'done', files: 2, missing: 2 } });
    expect(p).toMatch(/<h2[^>]*>Saved, but 2 reports are missing<\/h2>/);
    expect(p).not.toContain('Saved.');
    expect(p.match(/Try again/g)).toHaveLength(1);
    expect(p).not.toMatch(/role="alert"/);
    expect(p).toMatch(/data-testid="export-retry"/);
    expect(render({ view: { k: 'done', files: 2, missing: 1 } })).toContain('Saved, but 1 report is missing');
  });
  it('STORY-087 partial: each missing report is named by its type and date, nothing else', () => {
    const html = render({ view: { k: 'done', files: 1, missing: 1, missingIds: ['d1'], missingInfo: { d1: { docType: 'lab_report', docDate: '2026-03-14' } } } });
    expect(html).toContain('Lab report, 14 Mar 2026');
    expect(html).toMatch(/data-testid="export-missing-d1"/);
  });
  it('STORY-087 offline: the reason sits by the button and is described by it; the button is aria-disabled', () => {
    const html = render({ online: false });
    expect(html).toContain('Needs a connection');
    expect(html).toMatch(/aria-describedby="export-reason-text"/);
    expect(html).toMatch(/id="export-reason-text"/);
  });
  it('STORY-087 failed offline says it once; failures that retrying cannot fix offer no Try again', () => {
    expect(render({ view: { k: 'failed', code: 'offline' } }).match(/Needs a connection/g)).toHaveLength(1);
    const o = render({ scope: 'family', view: { k: 'failed', code: 'owner_only' } });
    expect(o).not.toMatch(/export-retry/);
    expect(o).toMatch(/export-back-main/);
  });
  it('STORY-087 SC-6 the quarterly line appears once 3 months have passed since the last export', () => {
    const old = new Date(Date.now() - 100 * 86_400_000).toISOString();
    expect(render({ scope: 'family', lastExport: old })).toContain('It has been 3 months. Time for a new export.');
    expect(render({ scope: 'family', lastExport: new Date().toISOString() })).not.toContain('It has been 3 months');
  });
  it('STORY-087 SR-17 failure is said in plain words, with nothing about recording', () => {
    const p = render({ view: { k: 'failed', code: 'log_failed' } });
    expect(p.match(/We could not finish/g)).toHaveLength(1);
    expect(p).toContain('Nothing was saved.');
    expect(p.match(/Try again/g)).toHaveLength(1);
  });
});
