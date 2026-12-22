import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { dayMonthYear, type PointInfo } from '@fhr/core';
import { radius, space } from '@fhr/ui';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { Button, useColors, useScale } from '../kit.tsx';

/** The text alternative of the chart ("Show as list"): one row per point, and TalkBack reads the row as the same sentence the chart's point reads. */
export function TrendTable(p: { n: number; test: string; points: PointInfo[]; sentences: Map<string, string>; calm: boolean; online: boolean; onSee?: (p: PointInfo) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const body = { color: c.onSurface, fontSize: sc.body.fontSize, lineHeight: sc.body.lineHeight } as const;
  const kind = p.calm ? 'calm' : 'standard';
  return (
    <View testID={`trend-table-${p.n}`} accessibilityRole="list" accessibilityLabel={t('trends.table.caption', { test: p.test })}>
      <Text accessibilityRole="header" style={{ ...body, fontWeight: '700', marginVertical: space[2] }}>{t('trends.table.caption', { test: p.test })}</Text>
      {p.points.map((pt) => (
        <View key={pt.id} testID={`trend-row-${pt.id}`} accessible accessibilityLabel={p.sentences.get(pt.id)} style={{ paddingVertical: space[2], borderBottomWidth: 1, borderBottomColor: c.outlineVariant, borderRadius: radius.xs }}>
          <Text style={{ ...body, fontWeight: '700' }}>{dayMonthYear(pt.date)}</Text>
          <Text style={body}>{`${pt.valueText} ${pt.unit}`}</Text>
          <RangeStatus state={pt.status} size={kind} testId={`trend-row-status-${pt.id}`} />
          {pt.rangeText ? <Text style={body}>{t('trends.details.range', { range: `${pt.rangeText} ${pt.unit}` })}</Text> : null}
          {!pt.verified ? <StatusChip kind="unverified" size={kind} testId={`trend-row-status-${pt.id}`} /> : null}
          {pt.sourceDeleted
            ? <StatusChip kind="sourceDeleted" size={kind} testId={`trend-row-source-${pt.id}`} />
            : <Button kind="text" label={p.online ? t('trends.table.see') : t('trends.offline')} disabled={!p.online} testID={`trend-row-see-${pt.id}`} onPress={() => p.onSee?.(pt)} />}
        </View>
      ))}
    </View>
  );
}
