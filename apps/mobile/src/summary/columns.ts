import { useWindowDimensions } from 'react-native';
import { hasRangeLine, rangeLineLayout, type RangeLineRow } from '@fhr/core';
import { layout, space } from '@fhr/ui';

/**
 * The three columns of a result (components.md section 9), in dp at the normal text size: name 136, bar, number 64; on a narrow phone 130 and 56. A number of more than six characters takes 30 from the bar.
 * They grow a little with the text until the parts stand under each other (`useStacked`). The small bar is 96.
 */
export function useColumns(value: string, bar: 'big' | 'small'): { name: number; bar: number; value: number } {
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 390;
  const k = Math.min(Math.max(fontScale || 1, 1), 1.15);
  // a long number also takes the 6 that a wide phone gives the name, so that its bar still fits beside it at 412
  const name = (narrow || (bar === 'big' && value.length > 6) ? 130 : 136) * k;
  if (bar === 'small') return { name, bar: narrow ? 80 : 96, value: 0 };
  const number = (narrow ? 56 : 64) * k + (value.length > 6 ? 30 : 0);
  return { name, bar: Math.max(0, Math.floor(width - 2 * (narrow ? space[4] : layout.phoneSide) - name - number)), value: number };
}

/** True when a result has a bar but its column is too narrow for it: the bar then stands under the row, over its whole width, and never goes missing. */
export const barGoesUnder = (line: RangeLineRow | null, width: number): boolean => hasRangeLine(line) && rangeLineLayout(line!, width, 'table') === null;
