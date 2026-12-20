// STORY-068 AC9 and STORY-069 AC4: the activity screen has plain labels for `leave` and `remove` and names nobody the reader may not see.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { pageText } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ActivityScreen } = await import('../src/ActivityScreen.tsx');

const render = (entries: Parameters<typeof ActivityScreen>[0]['entries']) => pageText(renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ActivityScreen entries={entries} onLoadMore={() => {}} onRetry={() => {}} /></I18nextProvider>));

describe('STORY-068 STORY-069 activity labels', () => {
  it('STORY-068 AC9 a leave reads "<actor> left the family" and a former member is not named', () => {
    expect(render([{ id: '1', at: '2026-12-21T10:00:00Z', action: 'leave', actor: { kind: 'former' } }])).toContain('Former member left the family');
  });
  it('STORY-069 AC4 a removal reads "<actor> removed a member" and the removed person is never named, even if a subject is given', () => {
    const t = render([{ id: '2', at: '2026-12-21T10:00:00Z', action: 'remove', actor: { kind: 'member', name: 'Olive Owner' }, subject: { name: 'Secret Name' } }]);
    expect(t).toContain('Olive Owner removed a member');
    expect(t).not.toContain('Secret Name');
  });
  it('STORY-068 an unknown action still reads "made a change"', () => {
    expect(render([{ id: '3', at: '2026-12-21T10:00:00Z', action: 'whatever', actor: { kind: 'system' } }])).toContain('System made a change');
  });
});
