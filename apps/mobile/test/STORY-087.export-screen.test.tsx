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
    expect(render({ scope: 'family', lastExport: null })).toContain('You have not exported yet.');
    expect(render({ scope: 'family', lastExport: '2026-09-12T10:00:00Z' })).toMatch(/Last export: 12 Sep/);
  });
  it('STORY-087 AC6 progress in words and numbers', () => {
    expect(render({ view: { k: 'running', done: 12, total: 200 } })).toContain('Adding report 12 of 200');
  });
  it('STORY-087 offline: Needs a connection is shown before anything starts', () => {
    expect(render({ online: false })).toContain('Needs a connection');
    expect(render({})).not.toContain('Needs a connection');
  });
  it('STORY-087 partial and failed states offer Try again, with plain words', () => {
    const p = render({ view: { k: 'done', files: 2, missing: 2 } });
    expect(p).toContain('2 files could not be added. Try again.');
    expect(p).toMatch(/data-testid="export-retry"/);
    expect(render({ view: { k: 'failed', code: 'failed' } })).toContain('We could not finish. Nothing was saved. Try again.');
  });
});
