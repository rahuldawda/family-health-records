import { memo } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import { asksSample, grouped, paperForm, type Doubt, type ReviewValue, type RowForm } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { ChoiceMark, useColors, useScale } from '../../kit.tsx';
import { useStacked } from '../../look.ts';
import { stillPress } from '../../still-press.ts';
import { Text } from '../../text.tsx';
import type { CheckLayout } from './layout.ts';
import { StripPicture } from './StripPicture.tsx';
import type { StripState } from './useStrips.ts';
import { doubtWords, shownRow } from './words.ts';

export interface RowActions { tick: (id: string, on: boolean) => void; fix: (id: string) => void; page: (id: string) => void; retry: () => void; undo: (id: string) => void; place: (id: string, y: number, h: number) => void }
export interface CheckRowProps {
  value: ReviewValue; group: 'closely' | 'newTests' | 'clear'; doubt?: Doubt;
  /** The paper does not say here whether this is of blood or of urine: the person is asked, until the name says it. */
  askSample?: boolean;
  /** False: there is nothing to agree with until the form was filled in. */
  tick: boolean;
  form: RowForm | undefined; ticked: boolean; gone: boolean; locked: boolean;
  strip: StripState | undefined; width: number; layout: CheckLayout;
  /** The first row of a group says what is what. */
  labels: boolean;
  act: RowActions;
}

/** One row (STORY-127 AC2 to AC7): what to check, only when in doubt; the paper; what the app read; "Same" and "Fix". It says nothing of its own about the result. */
export const CheckRow = memo(function CheckRow(p: CheckRowProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const stacked = useStacked(); // large text: the number goes under the name
  const { value: v, act } = p;
  const id = v.id;
  const s = shownRow(t, v, p.form);
  const off = p.form?.kind === 'notResult';
  const changed = p.form !== undefined && !off && p.form.kind !== 'same';
  const keep = p.group === 'newTests' && !changed;
  const ask = p.askSample === true && !off && asksSample(v, paperForm(v, p.form));
  const reading = [s.value, s.unit].filter(Boolean).join(' ');
  const can = p.tick || changed;
  const tickWord = keep ? t('checkAll.keepName') : t('checkAll.same');
  const fixWord = keep ? t('checkAll.chooseTest') : t('checkAll.fix');
  const label = (word: string) => (p.labels ? <Text style={{ ...sc.small, color: c.ink2, marginBottom: space[1], marginTop: space[2] }}>{word}</Text> : null);
  const line = { ...sc.body, color: c.ink } as const;
  const quiet = { ...sc.small, color: c.ink2 } as const;
  const target = sc.calm ? size.targetCalm : size.target;
  return (
    <View testID={`check-row-${id}`} onLayout={(e: LayoutChangeEvent) => act.place(id, e.nativeEvent.layout.y, e.nativeEvent.layout.height)} style={{ paddingVertical: space[3] }}>
      {p.doubt ? <Text testID={`check-doubt-${id}`} style={{ ...line, marginBottom: space[2] }}>{doubtWords(t, p.doubt, v)}</Text> : null}
      {ask ? <Text testID={`check-sample-${id}`} style={{ ...line, marginBottom: space[2] }}>{t('checkAll.askSample')}</Text> : null}
      {label(t('checkAll.onPaper'))}
      <StripPicture id={id} state={p.strip} alt={t('review.crop.alt', { text: v.rawText })} width={p.width} layout={p.layout} onOpen={act.page} onRetry={act.retry} />
      {label(t('checkAll.appRead'))}
      {off ? null : (
        <View style={{ marginTop: p.labels ? 0 : space[3] }}>
          <View style={stacked ? null : { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', columnGap: space[3] }}>
            <Text testID={`check-name-${id}`} style={{ ...line, flexShrink: 1 }}>{s.name}</Text>
            <Text testID={`check-value-${id}`} style={{ ...sc.small, color: c.ink2 }}><Text style={{ fontSize: sc.regular.value.size, lineHeight: sc.regular.value.lineHeight, color: c.ink, fontVariant: ['tabular-nums'] }}>{grouped(s.value)}</Text>{s.unit ? ['', s.unit].join(' ') : ''}</Text>
          </View>
          {s.range ? <Text testID={`check-range-${id}`} style={quiet}>{s.range}</Text> : null}
          {s.mark ? <Text testID={`check-mark-${id}`} style={quiet}>{t('checkAll.paperMarks', { word: s.mark === 'high' ? t('status.high') : t('status.low') })}</Text> : null}
          {changed ? <Text testID={`check-changed-${id}`} style={quiet}>{t('checkAll.youChanged')}</Text> : null}
        </View>
      )}
      {p.gone ? <Text testID={`check-gone-${id}`} accessibilityLiveRegion="polite" style={{ ...line, paddingVertical: space[3] }}>{t('checkAll.gone')}</Text> : off ? (
        <View testID={`check-off-${id}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[3] }}>
          <Text style={{ ...line, flexShrink: 1 }}>{t('checkAll.marked')}</Text>
          <Pressable testID={`check-undo-${id}`} accessibilityRole="button" accessibilityLabel={[t('common.undo'), s.name].join(', ')} accessibilityState={{ disabled: p.locked }} {...stillPress(p.locked ? undefined : () => act.undo(id))} style={{ minHeight: target, minWidth: target, justifyContent: 'center', alignItems: 'flex-end' }}><Text style={{ ...line, fontWeight: '500' }}>{t('common.undo')}</Text></Pressable>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
          {can ? (
            <Pressable testID={`check-tick-${id}`} accessibilityRole="checkbox" accessibilityState={{ checked: p.ticked, disabled: p.locked }} accessibilityLabel={[tickWord, s.name, reading].join(', ')} {...stillPress(p.locked ? undefined : () => act.tick(id, !p.ticked))} style={{ minHeight: target, flexGrow: 1, flexDirection: 'row', alignItems: 'center' }}>
              <ChoiceMark on={p.ticked} /><Text style={{ ...line, flexShrink: 1 }}>{tickWord}</Text>
            </Pressable>
          ) : <View />}
          <Pressable testID={`check-fix-${id}`} accessibilityRole="button" accessibilityState={{ disabled: p.locked }} accessibilityLabel={[fixWord, s.name].join(', ')} {...stillPress(p.locked ? undefined : () => act.fix(id))} style={{ minHeight: target, minWidth: 56, paddingLeft: space[5], justifyContent: 'center', alignItems: 'flex-end' }}><Text style={line}>{fixWord}</Text></Pressable>
        </View>
      )}
    </View>
  );
});
