// S5-B8 (STORY-028, contract question 6): a Home card opens that test's trend (TR-2). The test goes in memory, never in the address (no marker code in a URL), and the trend page reads it
// when it opens. Pressing Back on the trend returns to Home with the same card focused. Nothing here is stored on the device, and sign-out clears it.
let entry: { code: string } | null = null;
let focus: string | null = null;

export const openTrendFromHome = (code: string): void => { entry = { code }; focus = code; };
/** The test Home asked for, still set until the trend page has opened (read, not taken, so a second render sees it too). */
export const peekTrendEntry = (): { code: string } | null => entry;
export const clearTrendEntry = (): void => { entry = null; };
/** The card to focus when Home is shown again, once. */
export const takeReturnFocus = (): string | null => { const f = focus; focus = null; return f; };
/** Sign-out: nothing of the hop (the test, the card to focus) stays in memory for the next person. */
export const resetTrendHop = (): void => { entry = null; focus = null; };
