import { forwardRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@fhr/i18n';
import { REPORT_TYPE_WORD_KEY } from '@fhr/ui';
import { useStacked } from '../look.ts';
import { useRadius } from '../regular-sizes.tsx';
import type { ReportRowView } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { useColors, useScale } from '../kit.tsx';
import { Pill } from './Pill.tsx';

/** One row of DF-1: one focus stop with one accessible name ("<type>, <date>, <lab>, <person>, <n> out of range, values waiting, handwritten", each part only when shown). Calm: 96 dp. */
export const ReportRow = forwardRef<ComponentRef<typeof Pressable>, { r: ReportRowView; person: string | null; showPerson: boolean; /** May check this person's values: the chip says how many wait. */ canCheck?: boolean; onOpen: (id: string) => void; onRowLayout?: (id: string, y: number) => void }>(function ReportRow({ r, person, showPerson, canCheck, onOpen, onRowLayout }, ref) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const type = t(REPORT_TYPE_WORD_KEY[r.typeKey]);
  const date = r.documentDate ? formatDate(r.documentDate) : t('reports.row.noDate');
  const out = r.counts.out > 0 ? t('reports.row.out', { count: r.counts.out }) : null;
  const waiting = r.counts.waiting > 0 ? (canCheck ? t('reports.row.toCheck', { count: r.counts.waiting }) : t('reports.row.waiting')) : null;
  const handwritten = r.handwritten ? t('reports.row.handwritten') : null;
  const who = showPerson ? person : null;
  const label = [type, date, r.lab, who, out, waiting, handwritten].filter((x): x is string => !!x).join(', ');
  const arrows = r.counts.outHigh > 0 && r.counts.outLow > 0 ? '\u2191\u2193' : r.counts.outLow > 0 ? '\u2193' : '\u2191';
  const radius = useRadius();
  const head = sc.calm ? sc.heading : sc.body;
  const stacked = useStacked();
  if (sc.look) {
    const quiet = { ...sc.small, color: c.ink3 } as const;
    return (
      <Pressable
        ref={ref} onLayout={(e) => onRowLayout?.(r.id, e.nativeEvent.layout.y)} testID={`reports-row-${r.id}`} accessibilityRole="button" accessibilityLabel={label} onPress={() => onOpen(r.id)}
        style={{ minHeight: 64, justifyContent: 'center', paddingVertical: space[2] }}
      >
        <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: stacked ? 'column' : 'row', alignItems: stacked ? 'flex-start' : 'center' }}>
          {/* the year stands over the rows */}
          <Text testID={`reports-row-date-${r.id}`} style={{ ...sc.body, color: c.ink2, minWidth: 68, maxWidth: stacked ? undefined : 96, marginRight: space[2] }}>{r.documentDate ? date.replace(/ \d{4}$/, '') : date}</Text>
          <View style={{ flexGrow: 1, flexShrink: 1 }}>
            <Text testID={`reports-row-type-${r.id}`} style={{ ...sc.body, color: c.ink }}>{type}</Text>
            {/* the lab and how many are out of range share a line while there is room */}
            {r.lab || out ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {r.lab ? <Text testID={`reports-row-lab-${r.id}`} style={{ ...quiet, flexShrink: 1 }}>{r.lab}</Text> : null}
                {r.lab && out ? <Text style={quiet}>{COMMA}</Text> : null}
                {out ? <Text testID={`reports-row-out-${r.id}`} style={quiet}>{out}</Text> : null}
              </View>
            ) : null}
            {who ? <Text testID={`reports-row-person-${r.id}`} style={quiet}>{who}</Text> : null}
            {handwritten ? <Text testID={`reports-row-handwritten-${r.id}`} style={quiet}>{handwritten}</Text> : null}
          </View>
          {waiting ? <Text testID={`reports-row-waiting-${r.id}`} style={{ ...sc.small, color: c.ink, marginLeft: stacked ? 0 : space[3] }}>{waiting}</Text> : null}
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable
      ref={ref} onLayout={(e) => onRowLayout?.(r.id, e.nativeEvent.layout.y)} testID={`reports-row-${r.id}`} accessibilityRole="button" accessibilityLabel={label} onPress={() => onOpen(r.id)}
      style={[styles.row, { minHeight: sc.calm ? 96 : sc.rowMin, borderColor: c.outlineVariant }, sc.calm ? [styles.card, { borderRadius: radius.md }] : styles.line]}
    >
      <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <View style={styles.head}>
          <Text testID={`reports-row-type-${r.id}`} style={[head, { fontWeight: '700', color: c.onSurface, marginRight: space[3] }]}>{type}</Text>
          <Text testID={`reports-row-date-${r.id}`} style={[head, { color: c.onSurface }]}>{date}</Text>
        </View>
        {r.lab ? <Text testID={`reports-row-lab-${r.id}`} style={[sc.body, { color: c.onSurfaceVariant }]}>{r.lab}</Text> : null}
        {who ? <Text testID={`reports-row-person-${r.id}`} style={[sc.body, { color: c.onSurfaceVariant }]}>{who}</Text> : null}
        <View style={styles.chips}>
          {out ? <Pill icon={arrows} testID={`reports-row-out-${r.id}`}>{out}</Pill> : null}
          {waiting ? <Pill icon={'\u29D7'} testID={`reports-row-waiting-${r.id}`}>{waiting}</Pill> : null}
          {handwritten ? <Pill icon={'\u270E'} testID={`reports-row-handwritten-${r.id}`}>{handwritten}</Pill> : null}
        </View>
      </View>
    </Pressable>
  );
});

const COMMA = ', ';
const styles = StyleSheet.create({
  row: { justifyContent: 'center', paddingVertical: space[3], paddingHorizontal: space[4], minWidth: size.target },
  line: { borderBottomWidth: StyleSheet.hairlineWidth },
  card: { borderWidth: 2, marginBottom: space[3] },
  head: { flexDirection: 'row', flexWrap: 'wrap' },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
});
