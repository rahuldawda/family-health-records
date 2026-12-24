// STORY-014: a press that began on "Undo" counts even when the next value's picture arrives during it and pushes the bar away from under the pointer (seen in CI, WebKit, 320 at 200% text). Made-up values.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { T, idOf, openValue, seedReviewWorld, statusOf } from './support/review.ts';

test.beforeEach(() => { requireEnv(); });

type Held = { __hold?: boolean; __release: () => void };
/** In the page: while `__hold` is set, the drawing of a report page waits (the file is already there, so there is nothing to hold on the network). */
const holdDrawing = `
  const post = Worker.prototype.postMessage; const waiting = [];
  Worker.prototype.postMessage = function (...args) { if (window.__hold && args[0] && args[0].type === 'render') waiting.push(() => post.apply(this, args)); else post.apply(this, args); };
  window.__release = () => { window.__hold = false; waiting.splice(0).forEach((send) => send()); };`;

/** Answers the first value, which leaves the next value (on the next page of the report) with its picture still to come, and puts "Undo" in the middle of the window. */
async function answered(page: Page, percent: number) {
  const w = await seedReviewWorld(db());
  const id = idOf(w, 'LDL');
  await page.addInitScript(holdDrawing);
  await signInAs(page, 'owner');
  await openValue(page, id);
  await page.evaluate((p) => { document.documentElement.style.fontSize = `${p}%`; (window as unknown as Held).__hold = true; }, percent);
  await T(page, 'review-yes').click();
  const undo = T(page, 'review-undo');
  await expect(T(page, 'review-crop-loading')).toBeVisible();
  await expect(undo).toBeVisible();
  await undo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const at = (await undo.boundingBox())!;
  return { id, undo, at, x: at.x + at.width / 2, y: at.y + at.height / 2 };
}
/** The picture arrives while the pointer is down. Returns how far "Undo" moved. */
async function arrives(page: Page, from: number) {
  await page.evaluate(() => (window as unknown as Held).__release());
  await expect(T(page, 'review-crop-loading')).toHaveCount(0);
  await expect(T(page, 'review-crop').locator('img')).toBeVisible();
  await page.waitForTimeout(500); // the thing tested: the picture, its zoom step and the hidden-row line have all taken their place before the pointer goes up
  return Math.round((await T(page, 'review-undo').boundingBox())!.y - from);
}

/**
 * A finger on the page. Chromium takes real touches (its debugging protocol). Playwright has no such way into Firefox and WebKit, so there the page gets
 * the pointer events a browser makes of a touch: down, then up where the finger lifts, or cancel once the browser takes the touch over to scroll.
 */
async function finger(page: Page, browserName: string) {
  if (browserName === 'chromium') {
    const touch = await page.context().newCDPSession(page);
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y?: number) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x, y }] });
    return {
      down: async (x: number, y: number) => { await send('touchStart', x, y); },
      up: async () => { await send('touchEnd'); },
      swipeUp: async (x: number, y: number) => {
        const top = await page.evaluate(() => scrollY);
        await send('touchStart', x, y);
        for (let i = 1; i <= 8; i++) await send('touchMove', x, y - i * 20);
        await send('touchEnd');
        await expect.poll(() => page.evaluate(() => scrollY), 'the swipe scrolled').toBeGreaterThan(top);
      },
    };
  }
  let at = { x: 0, y: 0 };
  const send = (type: 'pointerdown' | 'pointerup' | 'pointercancel') => page.evaluate(([kind, x, y]) => {
    document.elementFromPoint(x, y)!.dispatchEvent(new PointerEvent(kind, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y }));
  }, [type, at.x, at.y] as const);
  return {
    down: async (x: number, y: number) => { at = { x, y }; await send('pointerdown'); },
    up: async () => { await send('pointerup'); },
    swipeUp: async (x: number, y: number) => { at = { x, y }; await send('pointerdown'); await send('pointercancel'); },
  };
}

for (const [width, height, percent] of [[320, 640, 200], [360, 740, 100], [1280, 900, 100]] as const) {
  test(`STORY-014 ${width} at ${percent}%: a press begun on "Undo" undoes although the picture moves the message during it (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const a = await answered(page, percent);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    const moved = await arrives(page, a.at.y);
    console.log(`UNDO MOVED ${width} at ${percent}%: ${moved}`);
    await page.mouse.up();
    await expect(a.undo).toHaveCount(0);
    await expect.poll(() => statusOf(db(), a.id)).toBe('pending');
  });
}

test('STORY-014 320 at 200%: a press that slides off "Undo" on purpose does not undo, and the keyboard still does (web)', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const a = await answered(page, 200);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x, a.y - 150, { steps: 5 });
  await page.mouse.up();
  await expect(a.undo).toBeVisible();
  await a.undo.press('Enter');
  await expect(a.undo).toHaveCount(0);
  await expect.poll(() => statusOf(db(), a.id)).toBe('pending');
});

test.describe('by touch', () => {
  test.use({ hasTouch: true });
  test('STORY-014 360: a finger held on "Undo" while the picture arrives still undoes; a swipe that starts on it scrolls and does not (web)', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const a = await answered(page, 100);
    const touch = await finger(page, browserName);
    await touch.swipeUp(a.x, a.y);
    await page.waitForTimeout(100); // time in which a wrong Undo would show; nothing on the page marks "no Undo came"
    await expect(a.undo).toBeVisible();
    await a.undo.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const at = (await a.undo.boundingBox())!;
    await touch.down(at.x + at.width / 2, at.y + at.height / 2);
    await arrives(page, at.y);
    await touch.up();
    await expect(a.undo).toHaveCount(0);
    await expect.poll(() => statusOf(db(), a.id)).toBe('pending');
  });
});
