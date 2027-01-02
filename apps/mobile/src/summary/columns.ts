import { useWindowDimensions } from 'react-native';
import { hasRangeLine, rangeLineLayout, type RangeLineRow } from '@fhr/core';
import { layout, space } from '@fhr/ui';

/** How wide a number in 24 of the display font is: a digit is 14.5 and a comma or point 5.7 (the font's own widths, apps/mobile/assets/fonts/FHRDisplay-Regular.ttf). */
const numberWidth = (value: string): number => [...value].reduce((w, ch) => w + (ch === ',' || ch === '.' ? 5.7 : 14.5), 0);

/** The narrowest large bar (components.md section 4). */
const LEAST_BAR = 140;

/**
 * The three columns of a result (components.md section 9), in dp at the normal text size: name 136, bar, number 64; on a narrow phone 130 and 56. A longer number takes its room from the bar.
 * They grow a little with the text until the parts stand under each other (`useStacked`). The small bar is 96.
 */
export function useColumns(value: string, bar: 'big' | 'small'): { name: number; /** Between the name and the bar, inside `name`. */ gap: number; bar: number; value: number; /** The width of a bar on a line of its own: that of the column, at least 140. */ under: number } {
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 390;
  const k = Math.min(Math.max(fontScale || 1, 1), 1.15);
  // a long number also takes the 6 that a wide phone gives the name, so that its bar still fits beside it at 412
  const name = (narrow || (bar === 'big' && value.length > 6) ? 130 : 136) * k;
  const gap = narrow ? space[1] : space[2];
  if (bar === 'small') return { name, gap, bar: narrow ? 80 : 96, value: 0, under: 0 };
  const usual = (narrow ? 56 : 64) * k;
  const room = (number: number) => Math.max(0, Math.floor(width - 2 * (narrow ? space[4] : layout.phoneSide) - name - number));
  // at least as wide as the number is drawn, or the phone would break it ("12,345" is wider than the column); the bar has 11 of air at its own ends
  const number = Math.max(usual + (value.length > 6 ? 30 : 0), Math.ceil(numberWidth(value) * Math.max(fontScale || 1, 1)) + 1);
  return { name, gap, bar: room(number), value: number, under: Math.max(LEAST_BAR, room(usual)) };
}

/** True when a result has a bar but its column is too narrow for it: the bar then stands under the row, where the bars of the others stand and as wide (`under`), and never goes missing. */
export const barGoesUnder = (line: RangeLineRow | null, width: number): boolean => hasRangeLine(line) && rangeLineLayout(line!, width, 'table') === null;
