// STORY-114 and STORY-101, web: a dialog the browser closed on its own is shown again; one the page took away is not.
import { expect, it, vi } from 'vitest';
import { keepEscape, stayOpen } from '../src/stay-open.ts';

const closed = (o: { isConnected: boolean; open: boolean }, target?: unknown) => {
  const dialog = { ...o, showModal: vi.fn() };
  stayOpen({ currentTarget: dialog, target: target ?? dialog } as never);
  return dialog.showModal.mock.calls.length;
};

it('STORY-114 a dialog closed by the browser alone is shown again', () => {
  expect(closed({ isConnected: true, open: false })).toBe(1);
  expect(closed({ isConnected: false, open: false }), 'the page took it away').toBe(0);
  expect(closed({ isConnected: true, open: true }), 'already open again').toBe(0);
  expect(closed({ isConnected: true, open: false }, {}), 'something inside it closed').toBe(0);
});
it('STORY-114 while Escape is off the browser does not hear of it; other keys work', () => {
  const stopped = (key: string) => { const e = { key, preventDefault: vi.fn() }; keepEscape(e as never); return e.preventDefault.mock.calls.length; };
  expect(stopped('Escape')).toBe(1);
  expect(stopped('Tab')).toBe(0);
});
