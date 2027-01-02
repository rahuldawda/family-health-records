// STORY-132 (docs/design/look/components.md sections 5 and 9): the values of one report in the look, in the order and the groups of the paper. A row opens what can be done with the value.
import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { grouped, hasRangeLine, homeName, lineRowOfListed, reportValueGroups, type ListedValue } from '@fhr/core';
import { size, space, typeLook } from '@fhr/ui';
import { BarsHeading } from '../AboutBars.tsx';
import { CorrectButton } from '../corrections/CorrectButton.tsx';
import { saidValue } from '../corrections/words.ts';
import { Button, Heading, Sheet, useColors, useScale } from '../kit.tsx';
import { rangeWords, useStacked } from '../look.ts';
import { RangeLine } from '../RangeLine.tsx';
import { RangeStatus, StatusChip } from '../RangeStatus.tsx';
import { asText } from '../regular-sizes.tsx';
import { StatusWord } from '../StatusMark.tsx';
import { barGoesUnder, useColumns } from '../summary/columns.ts';
import { Text } from '../text.tsx';
import { groupLabel } from '../trends/labels.ts';
import { usePointWords } from '../trends/words.ts';
import type { ReportValuesProps } from './ReportValues.tsx';

type Words = (v: ListedValue) => string | null;

/** The status and what else there is to say of a value, in words. */
function Said({ v, p, large }: { v: ListedValue; p: ReportValuesProps; large?: boolean }) {
  const { t } = useTranslation();
  const id = large ? `report-value-sheet-${v.id}` : `report-value-status-${v.id}`;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2] }}>
      {v.state ? <RangeStatus large={large} state={v.state} hollow={v.unverified} testId={id} /> : null}
      {v.unverified ? <View testID={large ? undefined : `report-value-unverified-${v.id}`}><StatusChip large={large} kind="unverified" testId={id} /></View> : null}
      {v.typed ? <View testID={large ? undefined : `report-value-typed-${v.id}`}><StatusChip large={large} kind="typed" testId={id} /></View> : null}
      {p.correct?.corrected.has(v.id) ? <View testID={large ? undefined : `report-value-corrected-${v.id}`}><StatusChip large={large} kind="corrected" testId={id} /></View> : null}
      {v.waiting ? <StatusWord large={large} state="" word={t('reports.values.toCheck')} testID={large ? undefined : `report-value-tocheck-${v.id}`} /> : null}
      {p.inTrash ? <View testID={large ? undefined : `report-value-deleted-${v.id}`}><StatusChip large={large} kind="sourceDeleted" testId={id} /></View> : null}
    </View>
  );
}

/** The range in the words of Home, "under 100"; null where the limits are not known or what the report printed decides nothing: that is then said as printed. */
function shortRange(t: ReturnType<typeof useTranslation>['t'], v: ListedValue): string | null {
  const own = v.waiting || v.state !== null ? v.limits : undefined;
  return own && (own.low !== null || own.high !== null) ? rangeWords(t, { low: own.low, high: own.high, refText: own.refText ?? undefined, unit: v.unit, rangeText: '', unread: undefined }) : null;
}

function Row({ v, p, label, range, onOpen, nodeRef }: { v: ListedValue; p: ReportValuesProps; label: string; range: string | null; onOpen?: () => void; nodeRef: (n: unknown) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const stacked = useStacked();
  const at = useColumns(grouped(v.value), 'big');
  const line = lineRowOfListed(v);
  const under = !stacked && barGoesUnder(line, at.bar);
  const name = (
    <View style={stacked ? null : { width: at.name, paddingRight: space[2] }}>
      <Text testID={`report-value-name-${v.id}`} style={{ ...sc.body, color: c.ink }}>{v.code ? homeName({ code: v.code, name: v.name }) : v.name}</Text>
      <Said v={v} p={p} />
    </View>
  );
  // a value with no bar says its range in words; the line draws nothing where there is nothing to draw
  const bar = line ? <RangeLine {...line} width={stacked ? undefined : under ? at.under : at.bar} unverified={v.unverified} testId={`report-value-rangeline-${v.id}`} /> : range ? <Text testID={`report-value-range-${v.id}`} style={{ ...sc.small, color: c.ink3, textAlign: stacked ? 'left' : 'center' }}>{shortRange(t, v) ?? range}</Text> : null;
  const value = (
    <View style={stacked ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space[2] } : { width: at.value, alignItems: 'flex-end' }}>
      <Text testID={`report-value-value-${v.id}`} style={{ ...asText(typeLook.value), color: c.ink, fontVariant: ['tabular-nums'] }}>{grouped(v.value)}</Text>
      {v.unit ? <Text style={{ ...sc.small, color: c.ink3 }}>{v.unit}</Text> : null}
    </View>
  );
  const inner = (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {stacked ? <View key="one">{name}{value}{bar}</View> : <View key="row" style={{ flexDirection: 'row', alignItems: 'flex-start' }}>{name}<View style={{ flexGrow: 1, width: at.bar }}>{under ? null : bar}</View>{value}</View>}
      {under ? <View style={{ marginTop: space[2], marginLeft: at.name, width: at.under }}>{bar}</View> : null}
    </View>
  );
  const box = { minHeight: size.target, paddingVertical: space[2], justifyContent: 'center' } as const;
  return onOpen
    ? <Pressable ref={nodeRef as never} testID={`report-value-${v.id}`} accessibilityRole="button" accessibilityLabel={label} onPress={onOpen} style={box}>{inner}</Pressable>
    : <View testID={`report-value-${v.id}`} accessible accessibilityLabel={label} style={box}>{inner}</View>;
}

export function LookValues({ rangeOf, ...p }: ReportValuesProps & { /** The range of a value as a sentence, or null. */ rangeOf: Words }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const words = usePointWords();
  const nodes = useRef(new Map<string, unknown>());
  const [open, setOpen] = useState<string | null>(null);
  const chosen = p.values.find((v) => v.id === open) ?? null;
  const groups = reportValueGroups(p.values);
  const said = (v: ListedValue) => { const s = saidValue(v.value, v.unit, words).said; return `${s.value} ${s.unit}`.trim(); };
  const status = (v: ListedValue) => [
    v.state === 'high' ? t('status.high') : v.state === 'low' ? t('status.low') : v.state === 'in_range' ? t('status.inRange') : v.state === 'unclear' ? t('status.unclear') : v.state ? t('status.noRange') : '',
    v.waiting ? t('reports.values.toCheck') : '', v.unverified ? t('status.unverified') : '', v.typed ? t('checkAll.typed') : '', p.correct?.corrected.has(v.id) ? t('changes.corrected') : '', p.inTrash ? t('status.sourceDeleted') : '',
  ];
  const label = (v: ListedValue) => [v.name, said(v), ...status(v), rangeOf(v) ?? ''].filter(Boolean).join(', ');
  return (
    <View testID="report-values">
      {groups.map((g, i) => (
        <View key={g.key} testID={`report-group-${g.key}`}>
          {/* the "?" stands beside the first heading, when at least one value has a bar */}
          {i === 0 && p.values.some((v) => hasRangeLine(lineRowOfListed(v))) ? <BarsHeading id="report" words={groupLabel(t, g.key)} /> : <Heading>{groupLabel(t, g.key)}</Heading>}
          {g.values.map((v) => <Row key={v.id} v={v} p={p} label={label(v)} range={rangeOf(v)} nodeRef={(n) => { nodes.current.set(v.id, n); }} onOpen={p.inTrash ? undefined : () => setOpen(v.id)} />)}
        </View>
      ))}
      {chosen ? (
        <Sheet onClose={() => setOpen(null)}>
          <Text testID="report-value-sheet" accessibilityRole="header" style={{ ...asText(typeLook.title), color: c.ink }}>{chosen.name}</Text>
          <Text style={{ ...asText(typeLook.hero), color: c.ink, marginTop: space[3], fontVariant: ['tabular-nums'] }} accessibilityLabel={said(chosen)}>{grouped(chosen.value)}<Text style={{ ...sc.body, color: c.ink2 }}>{` ${chosen.unit}`}</Text></Text>
          <Said v={chosen} p={p} large />
          {rangeOf(chosen) ? <Text style={{ ...sc.body, color: c.ink2 }}>{rangeOf(chosen)}</Text> : null}
          <View style={{ height: space[3] }} />
          <Button
            kind="primary" testID={`report-value-see-${chosen.id}`} label={t('trends.details.see')}
            hint={p.date ? t('reports.values.seeName', { test: chosen.name, date: p.date }) : t('reports.values.seeNameUndated', { test: chosen.name })}
            onPress={() => { setOpen(null); p.onSee(chosen, nodes.current.get(chosen.id)); }}
          />
          {/* a value still to check has its own way in, "Values to check" */}
          {p.correct?.open && !chosen.waiting ? <CorrectButton id={chosen.id} testID={`report-value-change-${chosen.id}`} test={chosen.name} value={said(chosen)} date={p.date} online={p.correct.online} onPress={() => { const node = nodes.current.get(chosen.id); setOpen(null); p.correct?.open?.(chosen.id, node); }} /> : null}
          <Button kind="text" testID="report-value-close" label={t('person.sheet.close')} onPress={() => setOpen(null)} />
        </Sheet>
      ) : null}
    </View>
  );
}
