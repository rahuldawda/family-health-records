// STORY-071 (UI, mobile): a saved emergency card has a sentence of its own, and the date of every entry stands on a line of its own, in the muted colour.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { color } from '@fhr/ui';

// the stand-in draws no styles; here each Text shows its own
vi.mock('react-native', async () => {
  const { reactNativeStub } = await import('./helpers/rn-stub.tsx');
  const Text = (p: { children?: React.ReactNode; style?: unknown }) => <span data-style={JSON.stringify(Object.assign({}, ...[p.style].flat(9).filter(Boolean)))}>{p.children}</span>;
  return new Proxy(reactNativeStub as object, { get: (on, k) => (k === 'Text' ? Text : Reflect.get(on, k)), has: (on, k) => Reflect.has(on, k) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ActivityScreen } = await import('../src/ActivityScreen.tsx');
import { byId, text } from './helpers/html.ts';

type Entry = Parameters<typeof ActivityScreen>[0]['entries'][number];
const html = (e: Partial<Entry>) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ActivityScreen entries={[{ id: 'x', at: '2026-12-20T09:30:00Z', action: 'emergency_edit', actor: { kind: 'member', name: 'Ravi Shah' }, ...e }]} onLoadMore={() => {}} onRetry={() => {}} onOpenReport={() => {}} /></I18nextProvider>);

describe('STORY-071 a saved emergency card in Activity', () => {
  it.each<[string, Partial<Entry>, string]>([
    ['a person the reader can see', { subject: { name: 'Asha' } }, "Ravi Shah saved Asha's emergency card"],
    ['the actor\'s own', { subject: { name: 'Ravi Shah' }, own: true }, 'Ravi Shah saved their own emergency card'],
    ['a person the reader cannot see', { subject: { hidden: true } }, "Ravi Shah saved someone's emergency card"],
  ])('STORY-071 AC1 %s', (_who, e, words) => { expect(text(byId(html(e), 'activity-entry-x'))).toContain(words); expect(html(e)).not.toContain('activity-link-'); });
});

describe('STORY-071 the date of an entry', () => {
  it.each<[string, Partial<Entry>]>([
    ['a sentence', { action: 'join' }],
    ['a report that is gone', { action: 'upload', subject: { name: 'Asha' }, document: { id: 'd', type: null, state: 'deleted' } }],
    ['a report that opens', { action: 'upload', subject: { name: 'Asha' }, document: { id: 'd', type: 'lab_report', state: 'present' } }],
  ])('STORY-071 has a line of its own, muted: %s', (_what, e) => {
    // the same Text goes on, so TalkBack has one stop; the line break comes with the date
    const date = /<span data-style="([^"]*)">\n(?:<!-- -->)?20 Dec 2026<\/span>/.exec(html(e));
    expect(date, html(e)).not.toBeNull();
    expect(JSON.parse(date![1]!.replaceAll('&quot;', '"'))).toEqual({ color: color.light.onSurfaceVariant });
  });
});
