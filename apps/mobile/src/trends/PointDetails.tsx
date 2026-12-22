import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { dayMonthYear, type PointInfo } from '@fhr/core';
import { radius, size, space, type, typeCalm } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { Button, useColors } from '../kit.tsx';

/** TR-3: a bottom sheet over the trend. System Back and "Close" close it; "See on report" is the main action unless the source is deleted. */
export function PointDetails(p: { points: PointInfo[]; calm: boolean; online: boolean; onClose: () => void; onSee?: (p: PointInfo) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const ts = p.calm ? typeCalm : type;
  const body = { color: c.onSurface, fontSize: ts.body.size, lineHeight: ts.body.lineHeight, marginBottom: space[1] } as const;
  const kind = p.calm ? 'calm' : 'standard';
  return (
    <Modal transparent animationType="slide" visible onRequestClose={p.onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
        <View testID="trend-details" accessibilityViewIsModal style={{ backgroundColor: c.surface, padding: space[4], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '90%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" testID="trend-details-title" style={{ ...body, flex: 1, fontSize: 22, lineHeight: 30, fontWeight: '700' }}>{t('trends.details.title')}</Text>
            <Pressable testID="trend-details-close" accessibilityRole="button" accessibilityLabel={t('trends.details.close')} onPress={p.onClose} style={{ minHeight: p.calm ? size.targetCalm : size.target, minWidth: size.target, justifyContent: 'center', paddingHorizontal: space[3] }}>
              <Text style={{ ...body, color: c.primary }}>{t('trends.details.close')}</Text>
            </Pressable>
          </View>
          <ScrollView>
            {p.points.length > 1 ? <Text accessibilityLiveRegion="polite" style={{ ...body, color: c.onSurfaceVariant }}>{t('trends.details.stack', { count: p.points.length })}</Text> : null}
            {p.points.map((pt) => (
              <View key={pt.id} testID={`trend-detail-${pt.id}`} accessibilityLabel={pt.seriesName} style={{ marginVertical: space[2], padding: space[3], borderWidth: 1, borderColor: c.outlineVariant, borderRadius: radius.md }}>
                <Text style={{ ...body, fontWeight: '700' }}>{pt.seriesName}</Text>
                <Text testID={`trend-detail-date-${pt.id}`} style={{ ...body, color: c.onSurfaceVariant }}>{dayMonthYear(pt.date)}</Text>
                <Text testID={`trend-detail-value-${pt.id}`} style={{ ...body, fontSize: p.calm ? 44 : type.title.size, lineHeight: p.calm ? 52 : type.title.lineHeight, fontWeight: '700' }}>{`${pt.valueText} ${pt.unit}`}</Text>
                <RangeStatus state={pt.status} size={kind} testId={`trend-detail-status-${pt.id}`} />
                {pt.rangeText ? <Text testID={`trend-detail-range-${pt.id}`} style={body}>{t('trends.details.range', { range: `${pt.rangeText} ${pt.unit}` })}</Text> : null}
                {pt.reported ? (
                  <View testID={`trend-detail-reported-${pt.id}`}>
                    <Text style={body}>{t('trends.details.reported', { value: pt.reported.text, unit: pt.reported.unit })}</Text>
                    {pt.printedRange ? <Text style={body}>{t('trends.details.printed', { range: pt.printedRange.text, unit: pt.printedRange.unit })}</Text> : null}
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[1] }}>
                  {!pt.verified ? <View testID={`trend-detail-unverified-${pt.id}`}><StatusChip kind="unverified" size={kind} testId={`trend-detail-status-${pt.id}`} /></View> : null}
                  {pt.sourceDeleted ? <View testID={`trend-detail-deleted-${pt.id}`}><StatusChip kind="sourceDeleted" size={kind} testId={`trend-detail-status-${pt.id}`} /></View> : null}
                </View>
                {pt.sourceDeleted
                  ? <Text testID={`trend-deleted-note-${pt.id}`} style={body}>{t('trends.details.deletedNote')}</Text>
                  : <Button kind="primary" label={p.online ? t('trends.details.see') : t('trends.offline')} disabled={!p.online} testID={`trend-see-${pt.id}`} onPress={() => p.onSee?.(pt)} />}
              </View>
            ))}
            <DisclaimerFooter mode={p.calm ? 'calm' : 'standard'} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
