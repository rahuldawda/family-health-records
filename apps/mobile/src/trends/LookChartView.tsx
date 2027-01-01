import { Circle, G, Path, Rect, Svg, Text as SvgText } from 'react-native-svg';
import type { LookChart, LookChartPoint } from '@fhr/core';
import { fontFamily } from '@fhr/ui';
import { useColors } from '../kit.tsx';

/** The chart of one test in the look (docs/design/look/components.md section 4): the limits as lines with a pale fill between them, one ink line, a dot for each result and a triangle for one outside its own report's range; an
 * unverified one is hollow. Core's `lookChart` decides where everything stands. A drawing: what it shows is said by the elements over it and under it. */
export function LookChartView({ chart, text, small, testID }: { chart: LookChart; text: number; small?: boolean; testID?: string }) {
  const c = useColors();
  const label = { fontFamily: fontFamily.android.text, fontSize: text, fill: c.ink3 } as const;
  const mark = (p: LookChartPoint) => {
    const size = p.last ? (small ? 4.5 : 6) : 4.5;
    const ink = p.kind === 'triangle-up' ? c.high : p.kind === 'triangle-down' ? c.low : p.kind === 'diamond' ? c.ink2 : c.ink;
    const up = p.kind === 'triangle-up' ? 1 : -1;
    const look = { fill: p.hollow ? c.ground : ink, stroke: ink, strokeWidth: p.hollow ? 1.5 : 0 } as const;
    return (
      <G key={p.id}>
        <Circle cx={p.x} cy={p.y} r={size + (small ? 2 : 2.5)} fill={c.ground} />
        {p.kind === 'triangle-up' || p.kind === 'triangle-down' ? <Path d={`M${p.x - size} ${p.y + up * size * 0.85}H${p.x + size}L${p.x} ${p.y - up * size * 0.85}Z`} strokeLinejoin="round" {...look} />
          : p.kind === 'diamond' ? <Path d={`M${p.x} ${p.y - size}L${p.x + size} ${p.y}L${p.x} ${p.y + size}L${p.x - size} ${p.y}Z`} {...look} />
            : <Circle cx={p.x} cy={p.y} r={p.last ? (small ? 3 : 5) : 2.5} {...look} />}
      </G>
    );
  };
  // a small chart shows its newest result only; the line says the rest
  const marks = small ? chart.points.filter((p) => p.last) : chart.points;
  return (
    <Svg testID={testID} width={chart.width} height={chart.height} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {chart.bands.map((b) => <Rect key={`${b.x}-${b.top}`} x={b.x} y={b.top} width={b.width} height={Math.max(0, b.bottom - b.top)} fill={c.rangeFill} />)}
      {chart.limits.map((l) => <Path key={`${l.x1}-${l.y}`} d={`M${l.x1} ${l.y}H${l.x2}`} stroke={small ? c.track : c.band} strokeWidth={1} />)}
      {small ? null : chart.limits.map((l) => (l.label === null ? null : <SvgText key={`t${l.y}`} x={l.x2 + 10} y={l.y + text / 3} {...label}>{l.label}</SvgText>))}
      {chart.years.map((y) => <SvgText key={y.year} x={y.x} y={chart.height - 3} {...label}>{y.year}</SvgText>)}
      {chart.line === '' ? null : <Path d={chart.line} fill="none" stroke={c.ink} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />}
      {marks.map(mark)}
    </Svg>
  );
}
