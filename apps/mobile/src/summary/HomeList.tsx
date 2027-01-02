// STORY-132 AC6 (docs/design/look/components.md sections 5 and 9): the results of Home as a list in three groups, in the order of the report. Every result is in exactly one of them (core `homeGroups`).
import { useRef, useState, type ReactNode, type Ref } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { cardLabel, grouped, homeGroups, keepSign, lineRowOf, newerSentence, unreadWords, type HomeRow, type Summary, type SummarySource } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { Button, Heading, Sheet, useColors, useScale } from '../kit.tsx';
import { Icon } from '../Icon.tsx';
import { RangeLine } from '../RangeLine.tsx';
import { StatusWord } from '../StatusMark.tsx';
import { SeeLink } from '../SeeLink.tsx';
import { Text } from '../text.tsx';
import { rangeWords, useStacked } from '../look.ts';
import { scrollHomeTo } from '../home/home-scroll.ts';
import { barGoesUnder, useColumns } from './columns.ts';
import { useTextEnv, type CardNode } from './SummaryCard.tsx';

interface RowsProps { /** "N values wait": with nothing High or Low it stands directly under that sentence, so that it does not sound like an all-clear. */ waiting?: ReactNode; onOpen?: (code: string) => void; /** To the page of the report; `node` takes the TalkBack focus back. */ onSee?: (source: SummarySource, node: unknown) => void; names?: Readonly<Record<string, string>>; focusCode: string | null }

export function HomeList({ summary, ...p }: { summary: Summary } & RowsProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [help, setHelp] = useState(false);
  const g = homeGroups(summary);
  const back = useReturn();
  const each = (rows: HomeRow[], draw: (r: RowProps) => ReactNode) => rows.map((row) => draw({ row, name: p.names?.[row.card.code], onOpen: p.onOpen && !row.card.noTrend ? () => p.onOpen?.(row.card.code) : undefined, onSee: p.onSee && row.card.source ? (node: unknown) => p.onSee?.(row.card.source!, node) : undefined, ...(row.card.code === p.focusCode ? back : null) }));
  return (
    <>
      {/* a High or Low that cannot be drawn is said above this (the region's notice): "No High or Low" would then mislead, so the heading and that sentence go */}
      {g.out.length === 0 && summary.notShownFlagged > 0 ? p.waiting : <View testID="summary-out" style={{ marginTop: space[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: size.target }}>
          <Text accessibilityRole="header" testID="summary-out-title" style={{ ...sc.label, color: c.ink, fontWeight: '500', flexShrink: 1 }}>{t('summary.outTitle')}</Text>
          {g.out.length > 0 ? (
            <Pressable testID="summary-bars-help" accessibilityRole="button" accessibilityLabel={t('look.about')} onPress={() => setHelp(true)} style={{ width: size.target, height: size.target, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="help" color={c.ink3} />
            </Pressable>
          ) : null}
        </View>
        {/* no tick: nothing here says all is well */}
        {g.out.length === 0 ? <Text testID="summary-out-none" style={{ ...sc.body, color: c.ink2 }}>{summary.unclear > 0 ? t('summary.outNoneUnclear', { count: summary.unclear }) : t('summary.outNone')}</Text> : null}
        {g.out.length === 0 ? p.waiting : null}
        {each(g.out, (r) => <OutRow key={r.row.card.code} {...r} />)}
      </View>}
      {g.inRange.length > 0 ? <View testID="summary-in-range"><Heading>{t('look.inRange')}</Heading>{each(g.inRange, (r) => <InRangeRow key={r.row.card.code} {...r} />)}</View> : null}
      {g.other.length > 0 ? <View testID="summary-other"><Heading>{t('look.other')}</Heading>{each(g.other, (r) => <OtherRow key={r.row.card.code} {...r} />)}</View> : null}
      {help ? (
        <Sheet onClose={() => setHelp(false)}>
          <Text testID="summary-bars-title" accessibilityRole="header" style={{ ...sc.label, color: c.ink, fontWeight: '500', marginBottom: space[2] }}>{t('look.about')}</Text>
          <Text testID="summary-bars-text" style={{ ...sc.body, color: c.ink }}>{t('look.bars')}</Text>
          <Button kind="outlined" testID="summary-bars-close" label={t('person.sheet.close')} onPress={() => setHelp(false)} />
        </Sheet>
      ) : null}
    </>
  );
}

/** Back from a test that was opened here: once its row has its place, it is scrolled into view and then gets the focus, once. */
function useReturn(): { rowRef: Ref<CardNode>; onLayout: () => void } {
  const node = useRef<CardNode | null>(null);
  const done = useRef(false);
  return {
    rowRef: node,
    onLayout: () => {
      if (done.current) return;
      done.current = true;
      scrollHomeTo(node.current, space[4], () => {
        setTimeout(() => {
          const at = node.current ? findNodeHandle(node.current) : null;
          if (at !== null && at !== undefined) AccessibilityInfo.setAccessibilityFocus(at);
        }, 100);
      });
    },
  };
}

interface RowProps { row: HomeRow; name?: string; onOpen?: () => void; /** The way to the paper: for a result without a chart the row itself leads there. */ onSee?: (node: unknown) => void; rowRef?: Ref<CardNode>; onLayout?: () => void }

/** One result: a press opens its page. TalkBack reads the full name, the value, the status, the range and the date as one. */
function Frame({ row, name, onOpen, onSee, rowRef, onLayout, children, top }: RowProps & { children: ReactNode; top?: boolean }) {
  const env = useTextEnv();
  const { t } = useTranslation();
  const { card } = row;
  const label = cardLabel(name === undefined ? card : { ...card, name }, env);
  const style = { minHeight: size.target, paddingVertical: top ? space[3] : space[1], justifyContent: 'center' } as const;
  const inner = <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>{children}</View>;
  const own = useRef<CardNode | null>(null);
  if (!onOpen && onSee) return <Pressable ref={rowRef ?? own} accessible accessibilityRole="link" accessibilityLabel={label} accessibilityHint={t('trends.details.see')} testID={`summary-card-${card.code}`} onPress={() => onSee(own.current)} onLayout={onLayout} style={style}>{inner}</Pressable>;
  return onOpen
    ? <Pressable ref={rowRef} accessible accessibilityRole="button" accessibilityLabel={label} testID={`summary-card-${card.code}`} onPress={onOpen} onLayout={onLayout} style={style}>{inner}</Pressable>
    : <View ref={rowRef} accessible accessibilityLabel={label} testID={`summary-card-${card.code}`} onLayout={onLayout} style={style}>{inner}</View>;
}

/** What stands in small letters with a result besides its status: nobody checked it, its report was deleted, it is from an older report, or a newer one could not be read. */
function useNotes(row: HomeRow): { short: string[]; newer: string | null } {
  const { t } = useTranslation();
  const env = useTextEnv();
  const { card } = row;
  return {
    short: [card.unverified ? t('status.unverified') : null, card.sourceDeleted ? t('status.sourceDeleted') : null, row.older ? t('look.older', { date: env.formatDate(row.date) }) : null].filter((x): x is string => x !== null),
    newer: newerSentence(card, env),
  };
}

function Note({ children, testID }: { children: ReactNode; testID?: string }) {
  return <Text testID={testID} style={{ ...useScale().small, color: useColors().ink3 }}>{children}</Text>;
}

/** The number in the display font with its unit, at the right edge; under each other at large text. */
function Value({ row, width, stacked }: { row: HomeRow; width: number; stacked: boolean }) {
  const c = useColors();
  const sc = useScale();
  const { card } = row;
  const big = sc.regular.value;
  return (
    <View style={stacked ? { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: space[2], marginTop: space[1] } : { width, alignItems: 'flex-end' }}>
      <Text testID={`summary-value-${card.code}`} style={{ color: c.ink, fontSize: big.size, lineHeight: big.lineHeight, fontVariant: ['tabular-nums'] }}>{grouped(card.valueText)}</Text>
      <Text testID={`summary-unit-${card.code}`} style={{ ...sc.small, color: c.ink3 }}>{card.unit}</Text>
    </View>
  );
}

function OutRow(p: RowProps) {
  const { row, name } = p;
  const { card } = row;
  const c = useColors();
  const sc = useScale();
  const stacked = useStacked();
  const at = useColumns(grouped(card.valueText), 'big');
  const notes = useNotes(row);
  const line = lineRowOf(card);
  const under = !stacked && barGoesUnder(line, at.bar);
  const { t } = useTranslation();
  // a result with a sign ("<50") has no bar: its range stands there in words
  const bar = line ? <RangeLine {...line} width={stacked || under ? undefined : at.bar} unverified={card.unverified} testId={`summary-rangeline-${card.code}`} /> : <Text testID={`summary-range-${card.code}`} style={{ ...sc.small, color: c.ink3, textAlign: stacked ? 'left' : 'center' }}>{rangeWords(t, card)}</Text>;
  const words = (
    <View style={stacked ? null : { width: at.name, paddingRight: space[2] }}>
      <Text testID={`summary-name-${card.code}`} style={{ ...sc.body, color: c.ink }}>{name ?? row.shortName}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[2], marginTop: 2 }}>
        <StatusWord state={card.status} hollow={card.unverified} word="" testID={`summary-status-${card.code}`} markID={`summary-mark-${card.code}`} />
        {notes.short.map((n) => <Note key={n}>{n}</Note>)}
      </View>
    </View>
  );
  return (
    <Frame {...p} top>
      {stacked ? <View>{words}<Value row={row} width={0} stacked /><View style={{ marginTop: space[2] }}>{bar}</View></View> : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
          {words}
          <View style={{ flex: 1, marginTop: 1 }}>{under ? null : bar}</View>
          <Value row={row} width={at.value} stacked={false} />
        </View>
      )}
      {under ? <View style={{ marginTop: space[2] }}>{bar}</View> : null}
      {notes.newer !== null ? <Note testID={`summary-newer-${card.code}`}>{notes.newer}</Note> : null}
    </Frame>
  );
}

/** A row in range and one without a status: the name, the small bar, the number in the text font. The heading says the status. */
function SmallRow({ bar, under, ...p }: RowProps & { bar: ReactNode; under: string[] }) {
  const { row, name } = p;
  const { card } = row;
  const c = useColors();
  const sc = useScale();
  const stacked = useStacked();
  const at = useColumns(grouped(card.valueText), 'small');
  const words = (
    <View style={stacked ? null : { width: bar ? at.name : undefined, flexGrow: bar ? 0 : 1, flexShrink: bar ? 0 : 1, paddingRight: space[2] }}>
      <Text testID={`summary-name-${card.code}`} style={{ ...sc.body, color: c.ink }}>{name ?? row.shortName}</Text>
      {under.map((n) => <Note key={n}>{n}</Note>)}
    </View>
  );
  const value = (
    <Text style={{ ...sc.body, color: c.ink, textAlign: stacked ? 'left' : 'right', fontVariant: ['tabular-nums'], flexGrow: bar && !stacked ? 1 : 0, flexShrink: bar && !stacked ? 1 : 0 }}>
      <Text testID={`summary-value-${card.code}`}>{grouped(card.valueText)}</Text>
      <Text testID={`summary-unit-${card.code}`} style={{ ...sc.small, color: c.ink3 }}>{` ${card.unit}`}</Text>
    </Text>
  );
  return <Frame {...p}>{stacked ? <View>{words}{value}{bar}</View> : <View style={{ flexDirection: 'row', alignItems: 'center' }}>{words}{bar ? <View style={{ width: at.bar }}>{bar}</View> : null}{value}</View>}</Frame>;
}

function InRangeRow(p: RowProps) {
  const { card } = p.row;
  const notes = useNotes(p.row);
  const line = lineRowOf(card);
  // the room stays when a row has no bar, so that the numbers of the list keep their column
  // the first drawing already has the width of its column; the layout then says it again
  const width = useColumns(grouped(p.row.card.valueText), 'small').bar;
  return <SmallRow {...p} under={notes.short} bar={line ? <RangeLine {...line} small width={width} unverified={card.unverified} testId={`summary-rangeline-${card.code}`} /> : <View />} />;
}

function OtherRow(p: RowProps) {
  const { t } = useTranslation();
  const sc = useScale();
  const env = useTextEnv();
  const { card, reason } = p.row;
  const notes = useNotes(p.row);
  const why = reason === 'printed_words' ? keepSign(unreadWords(card.unread!, t('trends.words.asPrinted'))) : reason === 'unclear' ? t('look.notSure') : t('look.noRange');
  // "Not sure, see the report" is itself the way there, a stop of its own under the row; a row without a chart leads there as a whole
  if (reason !== 'unclear' || !p.onSee || !p.onOpen) return <SmallRow {...p} bar={null} under={[why, ...notes.short]} />;
  return (
    <View>
      <SmallRow {...p} bar={null} under={notes.short} />
      <SeeLink testID={`summary-see-${card.code}`} style={sc.small} spoken={[why, card.name, env.formatDate(card.date)].join(', ')} onPress={p.onSee} box={{ marginTop: -space[2], alignSelf: 'flex-start' }}>{why}</SeeLink>
    </View>
  );
}
