import { useRef } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { keepSign, dayMonthYear, isSigned, spokenSigned, unitWords, type Result } from '@fhr/core';
import { size, space, typeCalm, typeLook } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { isCorrected, isTyped } from '../corrections/marked.ts';
import { CorrectButton } from '../corrections/CorrectButton.tsx';
import { Button, useColors } from '../kit.tsx';
import { MarkerName } from '../MarkerName.tsx';
import { asText, useRegular, useRadius } from '../regular-sizes.tsx';
import { flatRow } from '../look-forms.ts';
import { useLook } from '../look.ts';
import { usePointWords } from './words.ts';

/** One result: what the card shows (the host builds it from the series and the report row). */
export interface DetailCard {
  point: Result; markerName: string; valueText: string; unit: string; lab: string | null; docDate: string | null;
  reported: { text: string; unit: string; printedRange: string | null } | null;
  rangeText: string | null;
}

/** TR-3: a bottom sheet over the trend. System Back and "Close" close it; "See on report" (v1.1, only when the host passes `onSee`: no button leads nowhere) is the main action unless the source is deleted. */
export function PointDetails(p: { cards: DetailCard[]; calm?: boolean; online: boolean; onClose: () => void; onSee?: (pointId: string, node?: unknown) => void; /** STORY-114: given only to a person who may correct. */ onCorrect?: (pointId: string) => void }) {
  const radius = useRadius();
  const nodes = useRef(new Map<string, unknown>()); // the pressed button, for TalkBack focus on the way back
  const { t } = useTranslation();
  const words = usePointWords();
  const c = useColors();
  const reg = useRegular(p.calm);
  const look = useLook() && !p.calm;
  const ts = p.calm ? typeCalm : reg.type;
  const body = { color: c.onSurface, fontSize: ts.body.size, lineHeight: ts.body.lineHeight, marginBottom: space[1] } as const;
  const kind = p.calm ? 'calm' : 'standard';
  return (
    <Modal transparent animationType="slide" visible onRequestClose={p.onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim }}>
        <View testID="trend-details" accessibilityViewIsModal style={{ backgroundColor: look ? c.surfaceContainer : c.surface, padding: space[4], borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, maxHeight: '90%' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text accessibilityRole="header" testID="trend-details-title" style={{ ...body, flex: 1, ...asText(reg.close.title), fontWeight: '700' }}>{p.cards[0] ? dayMonthYear(p.cards[0].point.date) : ''}</Text>
            <Pressable testID="trend-details-close" accessibilityRole="button" accessibilityLabel={t('trends.details.close')} onPress={p.onClose} style={{ minHeight: p.calm ? size.targetCalm : size.target, minWidth: size.target, justifyContent: 'center', paddingHorizontal: space[3] }}>
              <Text style={{ ...body, color: c.primary }}>{t('trends.details.close')}</Text>
            </Pressable>
          </View>
          <ScrollView>
            {p.cards.length > 1 ? <Text accessibilityLiveRegion="polite" style={{ ...body, color: c.onSurfaceVariant }}>{t('trends.details.stack', { count: p.cards.length })}</Text> : null}
            {p.cards.map((cd) => {
              const pt = cd.point;
              return (
                <View key={pt.id} testID={`trend-detail-${pt.id}`} accessibilityLabel={cd.markerName} style={{ marginVertical: space[2], padding: space[3], borderWidth: 1, borderColor: c.outlineVariant, borderRadius: radius.md, ...(look ? flatRow : null), ...(look ? { paddingVertical: 0 } : null) }}>
                  <MarkerName name={cd.markerName} style={{ ...body, fontWeight: '700' }} />
                  <Text testID={`trend-detail-value-${pt.id}`} accessibilityLabel={isSigned(pt) ? spokenSigned(pt.text, words, unitWords(pt.unit)) : undefined} style={{ ...body, ...asText(p.calm ? typeCalm.value : look ? typeLook.title : reg.type.title), fontWeight: look ? '400' : '700' }}>{`${cd.valueText} ${cd.unit}`}</Text>
                  <RangeStatus none={!isSigned(pt) && !!pt.unread} hollow={!pt.verified} state={pt.status} size={kind} testId={`trend-detail-status-${pt.id}`} sourceDeleted={pt.sourceDeleted} deletedIds={{ words: `trend-detail-deleted-${pt.id}` }} />
                  {cd.rangeText ? <Text testID={`trend-detail-range-${pt.id}`} style={body}>{keepSign(cd.rangeText)}</Text> : null}
                  {cd.lab ? <Text testID={`trend-detail-lab-${pt.id}`} style={body}>{cd.lab}</Text> : null}
                  {cd.reported ? (
                    <View testID={`trend-detail-reported-${pt.id}`}>
                      <Text style={body}>{t('trends.details.reported', { value: cd.reported.text, unit: cd.reported.unit })}</Text>
                      {cd.reported.printedRange ? <Text style={body}>{t('trends.details.printed', { range: cd.reported.printedRange })}</Text> : null}
                    </View>
                  ) : null}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginTop: space[1] }}>
                    {!pt.verified ? <View testID={`trend-detail-unverified-${pt.id}`}><StatusChip kind="unverified" size={kind} testId={`trend-detail-status-${pt.id}`} /></View> : null}
                    {(isSigned(pt) ? pt.corrected : isCorrected(pt)) ? <StatusChip kind="corrected" size={kind} testId={`trend-detail-corrected-${pt.id}`} /> : null}
                    {isTyped(pt) ? <StatusChip kind="typed" size={kind} testId={`trend-detail-status-${pt.id}`} /> : null}
                  </View>
                  {pt.sourceDeleted
                    ? <Text testID={`trend-deleted-note-${pt.id}`} style={body}>{t('trends.details.deletedNote')}</Text>
                    : p.onSee ? <Button kind="primary" label={p.online ? t('trends.details.see') : t('trends.offline')} disabled={!p.online} testID={`trend-see-${pt.id}`} focusRef={(node) => { nodes.current.set(pt.id, node); }} onPress={() => p.onSee?.(pt.id, nodes.current.get(pt.id))} /> : null}
                  {/* also for a deleted source (AC11): the value can still be corrected */}
                  {p.onCorrect ? <CorrectButton id={pt.id} testID={`trend-change-${pt.id}`} test={cd.markerName} value={`${cd.valueText} ${cd.unit}`} date={dayMonthYear(pt.date)} online={p.online} onPress={p.onCorrect} /> : null}
                </View>
              );
            })}
            <DisclaimerFooter mode={p.calm ? 'calm' : 'standard'} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
