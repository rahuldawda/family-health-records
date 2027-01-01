import { useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { Path, Svg } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { RANGE_LINE_SIZES, hasRangeLine, rangeLineLayout, rangeLineLimits, rangeLineShapes, type RangeLineRow } from '@fhr/core';
import { space, type, typeCalm } from '@fhr/ui';
import { useColors } from './kit.tsx';

export type RangeLineProps = RangeLineRow & { unverified?: boolean; look?: 'standard' | 'calm'; width?: number; testId?: string };

const STATUS = { high: 'statusHigh', low: 'statusLow', in_range: 'statusInRange' } as const;

/**
 * A value against its own report's range (STORY-130, tokens.md 4.3). It adds nothing the words do not say, so TalkBack skips it and it is not a target.
 * Core decides whether there is a bar, where everything stands and how it is drawn; nothing is drawn when it says no.
 */
export function RangeLine(p: RangeLineProps) {
  const c = useColors();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(p.width ?? 320);
  if (!hasRangeLine(p)) return null;
  const size = p.look === 'calm' ? 'calm' : 'card';
  const text = (p.look === 'calm' ? typeCalm : type).bodySmall;
  const { height, track } = RANGE_LINE_SIZES[size];
  // null only where there is no room for a bar: the box stays, so that it is measured again
  const at = rangeLineLayout(p, width, size);
  const shapes = at ? rangeLineShapes(at, width, size, p.status, p.unverified) : null;
  const limits = at ? rangeLineLimits(p, at, width, text.size * fontScale) : [];
  const id = (part: string) => (p.testId ? `${p.testId}-${part}` : undefined);
  const colour = c[STATUS[p.status as keyof typeof STATUS]];
  return (
    <View
      importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none" style={{ alignSelf: 'stretch' }}
      onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (w > 0) setWidth(w); }}
    >
      {shapes ? (
        <Svg testID={p.testId} width="100%" height={height} importantForAccessibility="no-hide-descendants">
          <Path testID={id('track')} d={shapes.track} stroke={c.outline} strokeWidth={track} fill="none" />
          <Path testID={id('segment')} d={shapes.segment} fill={c.chartBandFill} stroke={c.outline} strokeWidth={track} />
          <Path testID={id('marker')} d={shapes.marker} fill={p.unverified ? c.surfaceContainer : colour} stroke={p.unverified ? colour : c.surfaceContainer} strokeWidth={shapes.markerLine} />
          {shapes.arrow ? <Path testID={id('beyond')} d={shapes.arrow} fill="none" stroke={colour} strokeWidth={shapes.arrowLine} /> : null}
        </Svg>
      ) : null}
      {limits.length > 0 ? (
        <View testID={id('limits')} style={{ height: text.lineHeight * fontScale }}>
          {limits.map((l) => (
            <Text key={l.side} testID={id(`limit-${l.side}`)} numberOfLines={1} style={{ position: 'absolute', left: l.x - l.width / 2, width: l.width, textAlign: 'center', color: c.onSurfaceVariant, fontSize: text.size, lineHeight: text.lineHeight, fontVariant: ['tabular-nums'] }}>{l.text}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** What the bar is, once per page that has one (docs/clinical/range-bar.md, point 2). `rows` are the rows the page can draw. */
export function RangeLineNote({ rows, look, testID }: { rows: readonly (RangeLineRow | null)[]; look: 'standard' | 'calm'; testID: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const text = (look === 'calm' ? typeCalm : type).bodySmall;
  return rows.some(hasRangeLine) ? <Text testID={testID} style={{ color: c.onSurfaceVariant, fontSize: text.size, lineHeight: text.lineHeight, marginBottom: space[3] }}>{t('status.barNote')}</Text> : null;
}
