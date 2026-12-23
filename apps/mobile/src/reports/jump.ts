import { space } from '@fhr/ui';

/** Where "Go to year" scrolls: the y of the year's wrapper view, which is a direct child of the scroll view, so it is the offset in the scrolled content (the heading's own y is relative to its wrapper and is about 0). */
export const jumpTarget = (layouts: ReadonlyMap<string, { y: number }>, year: string): number | null => layouts.get(year)?.y ?? null;

/** Where Back from a report scrolls: the row, with its year's heading (measured, so it holds at any text size; the Standard list pins it over the top) and a small gap above it. */
export const backTarget = (rowY: number, headingHeight: number): number => Math.max(0, rowY - headingHeight - space[2]);
