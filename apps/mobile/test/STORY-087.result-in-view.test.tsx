// STORY-087 (Android, design review 1 Jan 2027): the result stands at the top of the page, so each new one scrolls the page back there. Somebody may have read to the end before pressing the button in the bar.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExportView } from '@fhr/core';
import { createI18n } from '@fhr/i18n';

const h = vi.hoisted(() => ({ effects: [] as { run: () => void; deps: unknown[] }[], page: { y: 0, scrollTo({ y }: { y: number }) { this.y = y; } } }));
vi.mock('react', async (real) => ({ ...(await real<typeof import('react')>()), useEffect: (run: () => void, deps: unknown[]) => { h.effects.push({ run, deps }); } }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
vi.mock('../src/kit.tsx', () => ({
  Screen: ({ scrollRef, children }: { scrollRef?: { current: unknown }; children: unknown }) => { if (scrollRef) scrollRef.current = h.page; return children; },
  BackButton: () => null, Banner: () => null, Body: () => null, Button: () => null, Title: () => null,
}));
const { ExportScreen } = await import('../src/ExportScreen.tsx');
const i18n = createI18n({ locale: 'en-IN' }).instance;

let before: unknown[] | undefined;
/** Draws the screen and runs its effect as React does: only when what it depends on has changed. */
function show(view: ExportView) {
  h.effects.length = 0;
  renderToString(<I18nextProvider i18n={i18n}><ExportScreen scope="mine" view={view} onStart={() => {}} onBack={() => {}} /></I18nextProvider>);
  const own = h.effects.find((e) => e.deps?.length === 1 && typeof e.deps[0] === 'string')!;
  if (own.deps[0] !== before?.[0]) own.run();
  before = own.deps;
}

describe('STORY-087 a new result is brought into view (Android)', () => {
  beforeEach(() => { before = undefined; h.page.y = 0; });

  it('STORY-087 from the end of the page back to the top: started, failed, tried again, saved', () => {
    show({ k: 'idle' });
    for (const view of [{ k: 'running', done: 0, total: 2 }, { k: 'failed', code: 'failed' }, { k: 'running', done: 0, total: 2 }, { k: 'done', files: 2, missing: 0 }] as ExportView[]) {
      h.page.y = 400;
      show(view);
      expect(h.page.y, view.k).toBe(0);
    }
  });

  it('STORY-087 the page stays where the person is before the start and while the count goes up', () => {
    h.page.y = 400;
    show({ k: 'idle' });
    expect(h.page.y).toBe(400);
    show({ k: 'running', done: 0, total: 3 });
    h.page.y = 400;
    show({ k: 'running', done: 1, total: 3 });
    expect(h.page.y).toBe(400);
  });
});
