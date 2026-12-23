import type { ScreenName } from '../secure-screens.ts';

/** The names of the Trends screens in the secure-screen list (FLAG_SECURE, STORY-078 AC5): the tab, one trend (with its table view and the details sheet) and the add-a-test sheet. */
export const TRENDS_SCREENS = { tab: 'trends', trend: 'trend', addTest: 'addTest' } as const satisfies Record<string, ScreenName>;
