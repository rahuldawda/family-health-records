/** Where "Go to year" scrolls: the y of the year's wrapper view, which is a direct child of the scroll view, so it is the offset in the scrolled content (the heading's own y is relative to its wrapper and is about 0). */
export const jumpTarget = (layouts: ReadonlyMap<string, { y: number }>, year: string): number | null => layouts.get(year)?.y ?? null;
