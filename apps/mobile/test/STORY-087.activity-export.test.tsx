// STORY-087 (UI, mobile): the owner's export has its own sentence in Activity. The entry is written before the file is made (record_export), so it says that the export was started, not that it is finished.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byId, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ActivityScreen } = await import('../src/ActivityScreen.tsx');

const row = (actor: { kind: 'member'; name: string } | { kind: 'former' }, action = 'export') =>
  text(byId(renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ActivityScreen entries={[{ id: 'x', at: '2026-12-20T09:30:00Z', action, actor }]} onLoadMore={() => {}} onRetry={() => {}} /></I18nextProvider>), 'activity-entry-x'));

describe('STORY-087 the export in Activity', () => {
  it('STORY-087 names who started it, with the date', () => {
    expect(row({ kind: 'member', name: 'Olive Owner' })).toMatch(/^Olive Owner started an export of the family's records\b.*20 Dec 2026/);
  });
  it('STORY-087 an owner whose account is gone is "Former member"', () => {
    expect(row({ kind: 'former' })).toContain("Former member started an export of the family's records");
  });
  it('STORY-087 AC11 a saved export has a sentence of its own', () => {
    expect(row({ kind: 'member', name: 'Olive Owner' }, 'export_saved')).toMatch(/^Olive Owner finished an export of the family's records\b.*20 Dec 2026/);
  });
});
