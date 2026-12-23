// STORY-092 AC4 (web-qa): the page title takes focus after the screen is already drawn, so it must not take it from a field someone is already in. When it did,
// Playwright's fill (focus, then insert) lost the typed name on FS-3 and "Add a name first" stayed. There is no DOM here: the effects of the real PageTitle are collected and run by hand.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageTitle } from '../src/Heading.tsx';

const hooks = vi.hoisted(() => ({ effects: [] as (() => void)[], h1: null as unknown }));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useRef: () => ({ current: hooks.h1 }),
  useEffect: (run: () => void) => { hooks.effects.push(run); },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: () => 'Family Health Records' }) }));

/** Draws the title while `focused` has the focus and runs its effects. Returns the heading's focus spy. */
function titleAppears(focused: string) {
  const focus = vi.fn();
  const document = { activeElement: { tagName: focused }, title: '' };
  vi.stubGlobal('document', document);
  hooks.effects = [];
  hooks.h1 = { focus, textContent: 'Add a person', ownerDocument: document };
  PageTitle({ children: 'Add a person' });
  hooks.effects.forEach((run) => run());
  return { focus, document };
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('STORY-092 AC4 the page title and a field already in use (web)', () => {
  it.each(['INPUT', 'SELECT', 'TEXTAREA'])('STORY-092 AC4 a focused %s keeps the focus when the title appears, so what is typed lands in it', (tag) => {
    const { focus, document } = titleAppears(tag);
    expect(focus).not.toHaveBeenCalled();
    expect(document.title).toBe('Add a person - Family Health Records');
  });
  it.each(['BODY', 'BUTTON', 'A'])('STORY-092 AC4 with the focus on %s the title still takes it', (tag) => {
    expect(titleAppears(tag).focus).toHaveBeenCalledWith({ preventScroll: true });
  });
});
