// STORY-051: an answer is used only while the screen that sent the request is still the one open.
import { describe, expect, it } from 'vitest';
import { createPlace } from '../src/index.ts';

describe('STORY-051 only if this is still the same request', () => {
  it('STORY-051 an answer is for the open screen until the person leaves it', () => {
    const place = createPlace();
    const here = place.ask();
    expect(here()).toBe(true);
    place.leave();
    expect(here()).toBe(false);
  });
  it('STORY-051 a request sent from the next screen is for that screen, and the old one stays stale', () => {
    const place = createPlace();
    const first = place.ask();
    place.leave();
    const second = place.ask();
    expect([first(), second()]).toEqual([false, true]);
  });
  it('STORY-051 two places do not leave for each other', () => {
    const page = createPlace();
    const dialog = createPlace();
    const here = page.ask();
    dialog.leave();
    expect(here()).toBe(true);
  });
});
