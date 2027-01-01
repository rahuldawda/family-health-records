// STORY-087 (Android): what happened comes before the explanation. On a 320x640 phone the explanation fills the screen, so a result below it was out of sight
// (job 164559238256: "Saved." was there, below the part that shows).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import type { ExportView } from '@fhr/core';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ExportScreen } = await import('../src/ExportScreen.tsx');

const show = (scope: 'family' | 'mine', view: ExportView) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ExportScreen scope={scope} view={view} lastExport={null} onStart={() => {}} onBack={() => {}} /></I18nextProvider>,
);
const EXPLAINS = { mine: 'You will get one file', family: 'One file with your family' };
const RESULTS: [string, ExportView][] = [
  ['export-progress', { k: 'running', done: 0, total: 3 } as ExportView],
  ['export-done', { k: 'done', files: 0, missing: 0 } as ExportView],
  ['export-partial', { k: 'done', files: 2, missing: 1, missingIds: ['a'] } as ExportView],
  ['export-error', { k: 'failed', code: 'failed' } as ExportView],
];

describe('STORY-087 the result of an export comes before the explanation (Android)', () => {
  it.each(['mine', 'family'] as const)('STORY-087 %s: progress, saved, partly saved and failed stand above the explanation', (scope) => {
    for (const [id, view] of RESULTS) {
      const html = show(scope, view);
      expect(html.indexOf(id), id).toBeGreaterThan(-1);
      expect(html.indexOf(EXPLAINS[scope]), id).toBeGreaterThan(html.indexOf(id));
    }
  });
});
