import { useState } from 'react';
import { View } from 'react-native';
import { Circle, Path, Rect, Svg } from 'react-native-svg';
import { rangeLineLayout, type RangeLineRow } from '@fhr/core';
import { useColors } from './kit.tsx';

export type RangeLineProps = RangeLineRow & { unverified?: boolean; look?: 'standard' | 'calm'; width?: number; testId?: string };

const SIZE = { standard: { height: 24, segment: 12, edge: 1.5, marker: 20, track: 2 }, calm: { height: 32, segment: 16, edge: 2, marker: 24, track: 3 } } as const;
const STATUS = { high: 'statusHigh', low: 'statusLow', in_range: 'statusInRange' } as const;
/** How far an open segment runs past the edge, so that side has no edge line (the drawing is clipped there). */
const OVER = 4;

/**
 * A value against its own report's range (STORY-107, tokens.md 4.3). It adds nothing the words do not say, so TalkBack skips it and it is not a target.
 * Core decides whether there is a line and where the marker sits; nothing is drawn when it says no.
 */
export function RangeLine(p: RangeLineProps) {
  const c = useColors();
  const [measured, setMeasured] = useState(p.width ?? 320);
  const size = SIZE[p.look ?? 'standard'];
  const at = rangeLineLayout(p, measured, size.marker);
  if (!at) return null;
  const { height, segment, marker } = size;
  const mid = height / 2;
  const half = marker / 2;
  const tall = half * 0.866;
  const x = at.markerX;
  const from = at.openStart ? -OVER : at.segmentStart;
  const to = at.openEnd ? measured + OVER : at.segmentEnd;
  const id = (part: string) => (p.testId ? `${p.testId}-${part}` : undefined);
  const colour = c[STATUS[p.status as keyof typeof STATUS]];
  const mark = { testID: id('marker'), fill: p.unverified ? c.surfaceContainer : colour, stroke: p.unverified ? colour : c.surfaceContainer, strokeWidth: p.unverified ? 2.5 : 2 };
  return (
    <View
      importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none" style={{ alignSelf: 'stretch', height }}
      onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (w > 0) setMeasured(w); }}
    >
      <Svg testID={p.testId} width="100%" height={height} importantForAccessibility="no-hide-descendants">
        <Path testID={id('track')} d={`M0 ${mid}H${measured}`} stroke={c.outline} strokeWidth={size.track} fill="none" />
        <Rect testID={id('segment')} x={from} y={mid - segment / 2} width={Math.max(0, to - from)} height={segment} fill={c.chartBandFill} stroke={c.outline} strokeWidth={size.edge} />
        {p.status === 'in_range'
          ? <Circle {...mark} cx={x} cy={mid} r={half} />
          : <Path {...mark} d={p.status === 'high' ? `M${x} ${mid - tall}L${x + half} ${mid + tall}H${x - half}Z` : `M${x - half} ${mid - tall}H${x + half}L${x} ${mid + tall}Z`} />}
      </Svg>
    </View>
  );
}
