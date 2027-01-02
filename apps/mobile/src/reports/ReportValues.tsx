import { useRef } from 'react';
import { View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { keepSign, lineRowOfListed, type ListedValue } from '@fhr/core';
import { space } from '@fhr/ui';
import { useRadius } from '../regular-sizes.tsx';
import { Body, Button, useColors, useScale } from '../kit.tsx';
import { RangeLine } from '../RangeLine.tsx';
import { RangeLineNote } from '../RangeLineNote.tsx';
import { CorrectButton } from '../corrections/CorrectButton.tsx';
import { saidValue } from '../corrections/words.ts';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { usePointWords } from '../trends/words.ts';
import { Pill } from './Pill.tsx';
import { MarkerName } from '../MarkerName.tsx';
import { LookValues } from './LookValues.tsx';
import { LoadingRows, LoadState } from '../LoadState.tsx';

export interface ReportValuesProps {
  status: 'loading' | 'ready' | 'error';
  values: readonly ListedValue[];
  /** The report's date as shown ("14 Jun 2026"), or null: read after each button's name. */
  date: string | null;
  inTrash: boolean;
  /** `node` is the button pressed, so that TalkBack focus can go back to it. */
  onSee: (value: ListedValue, node: unknown) => void;
  onRetry: () => void;
  /** STORY-114: `open` is there only for a person who may correct; `corrected` are the values that carry the mark, for everyone. */
  correct?: { corrected: ReadonlySet<string>; online: boolean; open?: (valueId: string, node: unknown) => void };
}

/** DF-3 "Values in this report" on Android (S5-B10, STORY-015 AC3): one card a value. Offline "See on report" stays and the page says it needs a connection (NAVIGATION 11.2 rule 2). */
export function ReportValues(p: ReportValuesProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const nodes = useRef(new Map<string, unknown>());
  const fixNodes = useRef(new Map<string, unknown>());
  const words = usePointWords();
  if (p.status === 'loading') return <LoadingRows testID="report-values-loading" words={t('reports.values.loading')}><Body testID="report-values-loading" live>{t('reports.values.loading')}</Body></LoadingRows>;
  if (p.status === 'error') {
    return (
      <LoadState testID="report-values-error" retryTestID="report-values-retry" onRetry={p.onRetry}>
        <View testID="report-values-error" accessibilityRole="alert">
          <Body>{t('common.loadFailed')}</Body>
          <Button kind="outlined" testID="report-values-retry" label={t('common.tryAgain')} onPress={p.onRetry} />
        </View>
      </LoadState>
    );
  }
  if (p.values.length === 0) return null;
  const rangeOf = (v: ListedValue) => (v.range === null ? null : v.range.kind === 'between' ? t('review.read.rangeBetween', { low: v.range.low, high: v.range.high, unit: v.range.unit }).trim() : keepSign(t('review.read.rangeText', { text: v.range.text })));
  if (sc.look) return <LookValues {...p} rangeOf={rangeOf} />;
  const size = sc.calm ? 'calm' : 'standard';
  const head = sc.calm ? sc.heading : sc.body;
  return (
    <View testID="report-values">
      {p.values.map((v) => {
        // a value still to check has its own way in, "Values to check"
        const open = v.waiting ? undefined : p.correct?.open;
        const said = saidValue(v.value, v.unit, words).said;
        const range = rangeOf(v);
        const row = lineRowOfListed(v);
        return (
          <View key={v.id} testID={`report-value-${v.id}`} style={{ borderWidth: sc.calm ? 2 : 1, borderColor: c.outlineVariant, borderRadius: radius.md, padding: space[3], marginBottom: space[3], minHeight: sc.calm ? 96 : undefined }}>
            <MarkerName testID={`report-value-name-${v.id}`} name={v.name} style={{ ...head, fontWeight: '700', color: c.onSurface }} tight={sc.body} />
            <Text testID={`report-value-value-${v.id}`} style={[head, { color: c.onSurface }]}>{[v.value, v.unit].filter(Boolean).join(' ')}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2], marginVertical: space[2] }}>
              {v.state ? <RangeStatus hollow={v.unverified} state={v.state} size={size} testId={`report-value-status-${v.id}`} /> : null}
              {v.unverified ? <View testID={`report-value-unverified-${v.id}`}><StatusChip kind="unverified" size={size} testId={`report-value-status-${v.id}`} /></View> : null}
              {v.typed ? <View testID={`report-value-typed-${v.id}`}><StatusChip kind="typed" size={size} testId={`report-value-status-${v.id}`} /></View> : null}
              {p.correct?.corrected.has(v.id) ? <View testID={`report-value-corrected-${v.id}`}><StatusChip kind="corrected" size={size} testId={`report-value-status-${v.id}`} /></View> : null}
              {v.waiting ? <Pill icon={'\u29D7'} testID={`report-value-tocheck-${v.id}`}>{t('reports.values.toCheck')}</Pill> : null}
              {p.inTrash ? <View testID={`report-value-deleted-${v.id}`}><StatusChip kind="sourceDeleted" size={size} testId={`report-value-status-${v.id}`} /></View> : null}
            </View>
            {row ? <RangeLine {...row} unverified={v.unverified} look={size} testId={`report-value-rangeline-${v.id}`} /> : null}
            {range ? <Body testID={`report-value-range-${v.id}`}>{range}</Body> : null}
            {p.inTrash ? null : (
              <Button
                kind="outlined" testID={`report-value-see-${v.id}`} label={t('trends.details.see')}
                hint={p.date ? t('reports.values.seeName', { test: v.name, date: p.date }) : t('reports.values.seeNameUndated', { test: v.name })}
                focusRef={(node) => { nodes.current.set(v.id, node); }} onPress={() => p.onSee(v, nodes.current.get(v.id))}
              />
            )}
            {open ? <CorrectButton id={v.id} testID={`report-value-change-${v.id}`} test={v.name} value={`${said.value} ${said.unit}`.trim()} date={p.date} online={p.correct!.online} focusRef={(node) => { fixNodes.current.set(v.id, node); }} onPress={() => open(v.id, fixNodes.current.get(v.id))} /> : null}
          </View>
        );
      })}
      <RangeLineNote rows={p.values.map(lineRowOfListed)} look={size} testID="report-values-bar-note" />
    </View>
  );
}
