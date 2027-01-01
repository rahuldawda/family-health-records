import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type TextStyle } from 'react-native';
import { Text } from './text.tsx';
import { Path, Svg } from 'react-native-svg';
import { RANGE_LINE_SIZES, grouped, hasRangeLine, rangeLineLayout, rangeLineLimits, rangeLineShapes, type RangeLineLayout, type RangeLineRow } from '@fhr/core';
import { type, typeCalm } from '@fhr/ui';
import { useColors } from './kit.tsx';
import { rangeWords, useLook } from './look.ts';
import { useTextScale } from './text-scale.tsx';

export type RangeLineProps = RangeLineRow & { unverified?: boolean; look?: 'standard' | 'calm'; /** The small bar of a row in range. */ small?: boolean; /** What the bar lies on, drawn round the mark. */ on?: string; width?: number; testId?: string };

const STATUS = { high: 'statusHigh', low: 'statusLow', in_range: 'statusInRange' } as const;

/** The limits under the big bar: two numbers under the ends of the grey part; "under 200" and "over 40" in words; two numbers that would touch as one line, "1,50,000 to 4,10,000" (components.md section 9). */
function LookLimits({ p, at, width, words, both, line, style, id }: { p: RangeLineProps; at: RangeLineLayout; width: number; words: string; both: boolean; line: number; style: TextStyle; id: string | undefined }) {
  const shown = p.shownLimits ?? p;
  const mid = (at.segmentStart + at.segmentEnd) / 2;
  const part = (key: string, text: string, place: TextStyle) => <Text key={key} testID={id && `${id.replace(/limits$/, 'limit')}-${key}`} style={[style, { position: 'absolute' }, place]}>{text}</Text>;
  const centred = (x: number): TextStyle => ({ left: x - 90, width: 180, textAlign: 'center' });
  return (
    <View testID={id} style={{ height: line, overflow: 'visible' }}>
      {both && shown.low !== null && shown.high !== null ? [part('low', grouped(String(shown.low)), centred(at.segmentStart)), part('high', grouped(String(shown.high)), centred(at.segmentEnd))]
        : at.openStart ? part('words', words, { right: Math.max(0, width - at.segmentEnd - 12), textAlign: 'right' })
          : at.openEnd ? part('words', words, { left: at.segmentStart })
            : part('words', words, centred(mid))}
    </View>
  );
}

/**
 * A value against its own report's range (STORY-130, tokens.md 4.3). It adds nothing the words do not say, so TalkBack skips it and it is not a target.
 * Core decides whether there is a bar, where everything stands and how it is drawn; nothing is drawn when it says no.
 */
export function RangeLine(p: RangeLineProps) {
  const { t } = useTranslation();
  const c = useColors();
  const textScale = useTextScale();
  const [width, setWidth] = useState(p.width ?? 320);
  const look = useLook() && p.look !== 'calm';
  if (!hasRangeLine(p)) return null;
  // the look: the big bar, or the small one of a row in range; a person in Calm keeps the bar they had
  const size = p.look === 'calm' ? 'calm' : !look ? 'card' : p.small ? 'small' : 'table';
  const text = (p.look === 'calm' ? typeCalm : type).bodySmall;
  const { height, track } = RANGE_LINE_SIZES[size];
  // null only where there is no room for a bar: the box stays, so that it is measured again
  const at = rangeLineLayout(p, width, size);
  const shapes = at ? rangeLineShapes(at, width, size, p.status, p.unverified) : null;
  const limits = at && !p.small ? rangeLineLimits(p, at, width, text.size * textScale) : [];
  const words = look && !p.small && at ? rangeWords(t, { ...(p.shownLimits ?? p), refText: p.refText ?? undefined }) : null;
  const id = (part: string) => (p.testId ? `${p.testId}-${part}` : undefined);
  const colour = look && p.status === 'in_range' ? c.ink : c[STATUS[p.status as keyof typeof STATUS]];
  const ground = p.on ?? (look ? c.ground : c.surfaceContainer);
  return (
    <View
      importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none" style={{ alignSelf: 'stretch' }}
      onLayout={(e) => { const w = Math.floor(e.nativeEvent.layout.width); if (w > 0) setWidth(w); }}
    >
      {shapes ? (
        <Svg testID={p.testId} width="100%" height={height} importantForAccessibility="no-hide-descendants">
          <Path testID={id('track')} d={shapes.track} stroke={look ? c.track : c.outline} strokeWidth={track} fill="none" />
          <Path testID={id('segment')} d={shapes.segment} fill={look ? c.band : c.chartBandFill} stroke={look ? c.band : c.outline} strokeWidth={look ? 0 : track} />
          <Path testID={id('marker')} d={shapes.marker} fill={p.unverified ? ground : colour} stroke={p.unverified ? colour : ground} strokeWidth={shapes.markerLine} />
          {shapes.arrow ? <Path testID={id('beyond')} d={shapes.arrow} fill="none" stroke={colour} strokeWidth={shapes.arrowLine} /> : null}
        </Svg>
      ) : null}
      {at && words ? <LookLimits p={p} at={at} width={width} words={words} both={limits.length === 2} line={text.lineHeight * textScale} style={{ color: c.ink3, fontSize: text.size, lineHeight: text.lineHeight, fontVariant: ['tabular-nums'] }} id={id('limits')} /> : null}
      {!look && limits.length > 0 ? (
        <View testID={id('limits')} style={{ height: text.lineHeight * textScale }}>
          {limits.map((l) => (
            <Text key={l.side} testID={id(`limit-${l.side}`)} numberOfLines={1} style={{ position: 'absolute', left: l.x - l.width / 2, width: l.width, textAlign: 'center', color: c.onSurfaceVariant, fontSize: text.size, lineHeight: text.lineHeight, fontVariant: ['tabular-nums'] }}>{l.text}</Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
