// Changing the window's width or the text size while a page is open, and waiting until the page has answered (STORY-133).
// The app learns a new width from a media query, and the width of a box from a ResizeObserver. Both are told in the browser's next frame, and React draws again after that, so a measurement
// made straight after page.setViewportSize can still meet the page of the width before.
import type { Page } from '@playwright/test';

/**
 * Waits until the page is laid out at its new size and two frames in a row have changed nothing in it: no element, text or attribute came, went or changed.
 * A frame is known from a new ResizeObserver, which the browser answers once in every frame that it lays out. requestAnimationFrame would not do: page.clock replaces it, and a paused clock never calls it.
 * A page that never rests (an endless animation that writes to the page) is left after 120 frames.
 */
export async function pageAnswered(page: Page, width?: number): Promise<void> {
  await page.evaluate(async (wanted) => {
    const root = document.documentElement;
    const seen = { changed: false };
    const changes = new MutationObserver(() => { seen.changed = true; });
    changes.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    const frame = () => new Promise<void>((done) => {
      const o = new ResizeObserver(() => {
        o.disconnect();
        // after the frame: what its observers asked for is drawn in tasks of its own
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => { port1.close(); done(); };
        port2.postMessage(null);
      });
      o.observe(root);
    });
    await frame();
    for (let still = 0, n = 0; still < 2 && n < 120; n++) {
      seen.changed = false;
      await frame();
      still = seen.changed || (wanted !== undefined && window.innerWidth !== wanted) ? 0 : still + 1;
    }
    changes.disconnect();
  }, width);
}

/** page.setViewportSize, and the page has answered it. Before a page is open it only sets the size. */
export async function resize(page: Page, size: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(size);
  await pageAnswered(page, size.width);
}
