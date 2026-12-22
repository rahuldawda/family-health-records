// STORY-058 (S5-B4, mobile unit): TalkBack reads why a row cannot be chosen. The accessibility label replaces the children, so it must carry the visible reason.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byId } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { PersonSheet } = await import('../src/person/PersonSheet.tsx');

const noop = () => {};
const people = [
  { id: 'p-m', name: 'Mina Member', age: 41, isYou: true }, { id: 'p-o', name: 'Olive Owner', age: 51 },
  { id: 'p-y', name: 'Yara Yonder', age: 74, withdrawn: true }, { id: 'p-k', name: 'Kiran Kid', age: 10, waiting: true },
];
const render = (o: Record<string, unknown> = {}) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><PersonSheet people={people} selectedId="p-m" everyone={false} showEveryone status="ready" offline={false} onPick={noop} onClose={noop} onRetry={noop} {...o} /></I18nextProvider>);
const label = (html: string, id: string) => byId(html, `whose-row-${id}`)!.attrs['aria-label'] ?? '';

describe('STORY-058 a disabled row says why in its accessibility label', () => {
  it('STORY-058 offline: the label of another person and of Everyone holds "Needs a connection"; the selected row does not', () => {
    const html = render({ offline: true });
    expect(label(html, 'p-o')).toContain('Needs a connection');
    expect(label(html, 'everyone')).toContain('Needs a connection');
    expect(label(html, 'p-m')).not.toContain('Needs a connection');
    expect(label(html, 'p-m')).toContain('Selected');
  });
  it('STORY-058 the waiting child and the withdrawn adult carry their chip words', () => {
    const html = render();
    expect(label(html, 'p-k')).toContain('Waiting for the owner to approve');
    expect(label(html, 'p-y')).toContain('Being deleted');
  });
});
