// STORY-087 CN-6 and SC-6 (Android): the export screen's states, in words.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ExportScreen } = await import('../src/ExportScreen.tsx');

const render = (p: Partial<Parameters<typeof ExportScreen>[0]>) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ExportScreen scope="mine" view={{ k: 'idle' }} onStart={() => {}} onBack={() => {}} {...p} /></I18nextProvider>,
);

describe('STORY-087 CN-6 and SC-6 export screen (Android)', () => {
  it('STORY-087 CN-6 idle: body, the note about reports added for others, a Download button', () => {
    const html = render({});
    expect(html).toContain('Download my data');
    expect(html).toContain('You choose the folder');
    expect(html).toContain('Reports you added for other people are not in your file');
    expect(html).toMatch(/data-testid="export-start"/);
  });
  it('STORY-087 SC-6 family: Last export line', () => {
    expect(render({ scope: 'family', lastExport: null })).toContain('No saved export in the last 12 months.');
    expect(render({ scope: 'family', lastExport: '2026-09-12T10:00:00Z' })).toMatch(/Last export: 12 Sep/);
  });
  it('STORY-087 AC6 progress in words and numbers', () => {
    expect(render({ view: { k: 'running', done: 11, total: 200 } })).toContain('Adding report 12 of 200');
  });
  it('STORY-087 CN-6 running: the button says it is working and is off; Back is hidden', () => {
    const html = render({ view: { k: 'running', done: 1, total: 3 } });
    expect(html).toContain('Making your file...');
    expect(html).not.toMatch(/data-testid="export-back"/);
  });
  it('STORY-087 CN-6 done: Saved, then the main button is Done and there is no second Download', () => {
    const html = render({ view: { k: 'done', files: 3, missing: 0 } });
    expect(html).toContain('Saved.');
    expect(html).toMatch(/data-testid="export-finish"/);
    expect(html).not.toMatch(/data-testid="export-start"/);
  });
  it('STORY-087 partial: each missing report is named by its type and date, as on the web', () => {
    const html = render({ view: { k: 'done', files: 1, missing: 2, missingIds: ['d1', 'd2'], missingInfo: { d1: { docType: 'lab_report', docDate: '2026-03-14' }, d2: { docType: 'prescription', docDate: null } } } });
    expect(html).toContain('Lab report, 14 Mar 2026');
    expect(html).toContain('Prescription');
    expect(html).toMatch(/data-testid="export-missing-d1"/);
  });
  it('STORY-087 offline: Needs a connection is shown before anything starts, and a failed-offline run says it once', () => {
    expect(render({ online: false })).toContain('Needs a connection');
    expect(render({})).not.toContain('Needs a connection');
    expect(render({ view: { k: 'failed', code: 'offline' } }).match(/Needs a connection/g)).toHaveLength(1);
  });
  it('STORY-087 SC-6 the quarterly line', () => {
    expect(render({ scope: 'family', lastExport: new Date(Date.now() - 100 * 86_400_000).toISOString() })).toContain('It has been 3 months. Time for a new export.');
  });
  /** What is read on the screen: no attributes, such as the button's accessibility label. */
  const words = (html: string) => html.replace(/<[^>]*>/g, ' ');
  it('STORY-087 partial: the notice says how many reports are missing and where the file is; failed says what happened; "Try again" is said once, on the button', () => {
    const p = render({ view: { k: 'done', files: 2, missing: 2 } });
    expect(p).toContain('Saved, but 2 reports are missing');
    expect(p).toContain('It is in the folder you chose.');
    expect(p).not.toContain('Saved.');
    expect(words(p).match(/Try again/g)).toHaveLength(1);
    expect(p).toMatch(/data-testid="export-retry"/);
    for (const code of ['failed', 'log_failed'] as const) {
      const f = render({ view: { k: 'failed', code } });
      expect(f).toContain('We could not finish');
      expect(f).toContain('Nothing was saved.');
      expect(words(f).match(/Try again/g)).toHaveLength(1);
    }
  });
});
