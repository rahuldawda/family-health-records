import { useMemo } from 'react';
import { View } from 'react-native';
import { darkRuns, qrMatrix } from '@fhr/core';

const SIZE = 240;
/** The white a QR code is read against, the same in every colour set (STORY-103 AC9). */
export const QR_LIGHT = '#FFFFFF';

/** The QR for `value`, drawn with plain Views from core's module matrix: one black bar per run of dark modules on a white square (no image, no extra library). Decorative: the invite screen names it. */
export function QrCode({ value }: { value: string }) {
  const { cell, rows } = useMemo(() => {
    const m = qrMatrix(value);
    return { cell: Math.max(1, Math.floor(SIZE / m.length)), rows: m.map((row) => darkRuns(row)) };
  }, [value]);
  const side = cell * rows.length;
  return (
    <View importantForAccessibility="no-hide-descendants" style={{ width: side, height: side, backgroundColor: QR_LIGHT }}>
      {rows.map((runs, y) => runs.map(([x, len]) => (
        <View key={`${y}-${x}`} style={{ position: 'absolute', left: x * cell, top: y * cell, width: len * cell, height: cell, backgroundColor: '#000000' }} />
      )))}
    </View>
  );
}
