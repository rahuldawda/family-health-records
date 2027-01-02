import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, View, type TextStyle } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { lineRowOf, type Summary, type SummaryCard as Card, type SummarySource, type SummaryView } from '@fhr/core';
import { size as targets, space, typeCalm } from '@fhr/ui';
import { Banner, Button, useColors } from '../kit.tsx';
import { Icon } from '../Icon.tsx';
import { RangeLineNote } from '../RangeLineNote.tsx';
import { SummaryGlyph } from './Glyph.tsx';
import { SummaryCardView, type CardNode } from './SummaryCard.tsx';
import { scrollHomeTo } from '../home/home-scroll.ts';
import { takeReturnFocus } from './trend-entry.ts';
import type { SummaryPage } from './SummaryProvider.tsx';
import { useRegular, useRadius } from '../regular-sizes.tsx';
import { useLook } from '../look.ts';
import { HomeList } from './HomeList.tsx';
import { CheckLine, EmptyPage, LoadingRows, LoadState } from '../LoadState.tsx';

type Look = 'standard' | 'calm';
export interface SummaryRegionProps {
  view: SummaryView;
  look?: Look;
  /** Replaces the dictionary's plain name of a test. */
  names?: Readonly<Record<string, string>>;
  /** True while the Values to check card below shows this person's count: the line under the last section is then not drawn. The one under "No High or Low results" always is. */
  cardShowsCount?: boolean;
  /** Who may check waiting values: "Check them" needs `canConfirm` and `onCheck` (S5-A11); "Waiting for <by> to check them." shows when `by` is set and the person may not. */
  waiting?: { by?: string | null; canConfirm?: boolean; onCheck?: () => void };
  /** Opens a card's trend. With it a card is one button; without it a card is plain text. */
  onOpenCard?: (code: string) => void;
  /** DF-4 for the value a card shows (AC-8); without it no card offers "See on report". */
  page?: SummaryPage;
  /** Set by the region itself: a card's "See on report" was pressed; `node` takes TalkBack focus back. */
  onSee?: (source: SummarySource, node: unknown) => void;
  /** Opens the Reports tab, where values that cannot be shown here are still to be read. */
  onOpenReports?: () => void;
  onRetry?: () => void;
  /** True when the phone says it is online. Calm then offers "Try again" after a failed read (a weak signal: nothing else would start a new one). */
  online?: boolean;
  /** For the markup of the state after "Show all". */
  initiallyExpanded?: { out?: boolean; latest?: boolean };
}
const weight = (w: number) => String(w) as TextStyle['fontWeight'];

/** A main button with its words as its name. */
function ActionButton({ label, spoken, onPress, testID, look, primary = false }: { label: string; /** What TalkBack reads instead of the label. */ spoken?: string; onPress?: () => void; testID: string; look: Look; primary?: boolean }) {
  const radius = useRadius();
  const c = useColors();
  const reg = useRegular(look === 'calm');
  const ts = look === 'calm' ? typeCalm : reg.type;
  const plain = useLook() && look === 'standard';
  if (plain) return <View style={{ alignItems: 'flex-start', marginTop: space[3] }}><Button kind={primary ? 'primary' : 'outlined'} tight testID={testID} label={label} spoken={spoken} onPress={onPress ?? (() => {})} /></View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={spoken ?? label} testID={testID} onPress={onPress} style={{ minHeight: look === 'calm' ? targets.targetCalm : reg.main, justifyContent: 'center', alignItems: 'center', borderRadius: radius.lg, borderWidth: 2, borderColor: c.primary, backgroundColor: primary ? c.accent : 'transparent', paddingHorizontal: space[5], marginTop: space[2], alignSelf: 'flex-start' }}>
      <Text style={{ color: primary ? c.onAccent : c.primary, fontSize: ts.label.size, lineHeight: ts.label.lineHeight, fontWeight: weight(ts.label.weight), textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

function Section({ focusCode, id, title, shown, all, hidden, more, moreSpoken, look, props, startOpen }: { focusCode: string | null; id: 'out' | 'latest'; title: string; shown: Card[]; all: Card[]; hidden: number; more: string; moreSpoken?: string; look: Look; props: SummaryRegionProps; startOpen: boolean }) {
  const c = useColors();
  const reg = useRegular(look === 'calm');
  const ts = look === 'calm' ? typeCalm : reg.type;
  // coming back from a card that "Show all" had added: the section opens again first, so that card exists to be focused
  const hiddenFocus = focusCode !== null && !shown.some((c) => c.code === focusCode) && all.some((c) => c.code === focusCode);
  const [open, setOpen] = useState(startOpen || hiddenFocus);
  const pressed = useRef(false);
  const firstAdded = useRef<CardNode | null>(null);
  const cards = open ? all : shown;
  const back = useRef<CardNode | null>(null);
  // back from a trend opened with a card: once that card has its layout, it is scrolled into view and then gets accessibility focus, once
  const returned = useRef(false);
  const onReturnLayout = () => {
    if (returned.current) return;
    returned.current = true;
    scrollHomeTo(back.current, space[4], () => {
      // after the scroll has been applied, as Reports does (S5-B9)
      setTimeout(() => {
        const node = back.current ? findNodeHandle(back.current) : null;
        if (node !== null && node !== undefined) AccessibilityInfo.setAccessibilityFocus(node);
      }, 100);
    });
  };
  // After "Show all" accessibility focus moves to the first card added.
  useEffect(() => {
    if (!open || !pressed.current) return;
    const node = firstAdded.current ? findNodeHandle(firstAdded.current) : null;
    if (node !== null && node !== undefined) AccessibilityInfo.setAccessibilityFocus(node);
  }, [open]);
  return (
    <View testID={`summary-${id}`} style={{ marginBottom: space[3] }}>
      <Text accessibilityRole="header" testID={`summary-${id}-title`} style={{ color: c.onSurface, fontSize: ts.title.size, lineHeight: ts.title.lineHeight, fontWeight: weight(ts.title.weight), marginBottom: space[2] }}>{title}</Text>
      {cards.map((card, i) => {
        const named = props.names?.[card.code] !== undefined ? { ...card, name: props.names[card.code]! } : card;
        return <SummaryCardView key={card.code} card={named} look={look} onOpen={props.onOpenCard && !card.noTrend ? () => props.onOpenCard?.(card.code) : undefined} cardRef={card.code === focusCode ? back : i === shown.length ? firstAdded : undefined} onLayout={card.code === focusCode ? onReturnLayout : undefined} online={props.online !== false} onSee={props.onSee && card.source ? (node) => props.onSee?.(card.source!, node) : undefined} />;
      })}
      {!open && hidden > 0 ? <ActionButton label={more} spoken={moreSpoken} testID={`summary-${id}-more`} look={look} onPress={() => { pressed.current = true; setOpen(true); }} /> : null}
    </View>
  );
}

function Body({ children, testID, look, live }: { children: React.ReactNode; testID?: string; look: Look; live?: 'polite' }) {
  const c = useColors();
  const reg = useRegular(look === 'calm');
  const ts = look === 'calm' ? typeCalm : reg.type;
  return <Text testID={testID} accessibilityLiveRegion={live} style={{ color: c.onSurface, fontSize: ts.body.size, lineHeight: ts.body.lineHeight, fontWeight: weight(ts.body.weight), marginBottom: space[2] }}>{children}</Text>;
}

function Content(p: { summary: Summary; look: Look; props: SummaryRegionProps; focusCode: string | null }) {
  const plain = useLook() && p.look === 'standard';
  const { t } = useTranslation();
  if (!plain) return <CalmContent {...p} />;
  const { summary, props } = p;
  const waiting = summary.waiting > 0 ? <View style={{ marginTop: space[2] }}><Body testID="summary-waiting-more" look="standard">{t('summary.waitingMore', { count: summary.waiting })}</Body></View> : null;
  return (
    <>
      <NotShownFlagged count={summary.notShownFlagged} look="standard" />
      <HomeList summary={summary} onOpen={props.onOpenCard} onSee={props.onSee} names={props.names} focusCode={p.focusCode} waiting={waiting} />
      {summary.outAll.length > 0 && !props.cardShowsCount ? waiting : null}
    </>
  );
}

/** Calm's cards (STORY-028), and what a person in Calm sees: unchanged by the new look. */
function CalmContent({ summary, look, props, focusCode }: { summary: Summary; look: Look; props: SummaryRegionProps; focusCode: string | null }) {
  const { t } = useTranslation();
  const reg = useRegular(look === 'calm');
  const ts = look === 'calm' ? typeCalm : reg.type;
  const c = useColors();
  const waitingLine = summary.waiting > 0 ? <Body testID="summary-waiting-more" look={look}>{t('summary.waitingMore', { count: summary.waiting })}</Body> : null;
  // "No High or Low in the latest results." would mislead beside a High or Low value that is not drawn: that heading and line then go
  return (
    <>
      <NotShownFlagged count={summary.notShownFlagged} look={look} />
      {summary.outAll.length === 0 && summary.notShownFlagged > 0 ? waitingLine : summary.outAll.length === 0 ? (
        <View testID="summary-out" style={{ marginBottom: space[3] }}>
          <Text accessibilityRole="header" testID="summary-out-title" style={{ color: c.onSurface, fontSize: ts.title.size, lineHeight: ts.title.lineHeight, fontWeight: weight(ts.title.weight), marginBottom: space[2] }}>{t('summary.outTitle')}</Text>
          {/* no tick: nothing here says all is well. What still waits is said straight away, before "Latest results" */}
          <Body testID="summary-out-none" look={look}>{summary.unclear > 0 ? t('summary.outNoneUnclear', { count: summary.unclear }) : t('summary.outNone')}</Body>
          {waitingLine}
        </View>
      ) : <Section focusCode={focusCode} id="out" title={t('summary.outTitle')} shown={summary.out} all={summary.outAll} hidden={summary.outHidden} more={t('summary.outMore', { count: summary.outAll.length })} moreSpoken={t('summary.outMoreSpoken', { count: summary.outAll.length })} look={look} props={props} startOpen={props.initiallyExpanded?.out === true} />}
      {summary.latestAll.length > 0 ? <Section focusCode={focusCode} id="latest" title={t('summary.latestTitle')} shown={summary.latest} all={summary.latestAll} hidden={summary.latestHidden} more={t('summary.latestMore', { count: summary.latestAll.length })} look={look} props={props} startOpen={props.initiallyExpanded?.latest === true} /> : null}
      <RangeLineNote rows={[...summary.outAll, ...summary.latestAll].map(lineRowOf)} look={look} testID="summary-bar-note" />
      {summary.outAll.length > 0 && !props.cardShowsCount ? waitingLine : null}
    </>
  );
}

/** Checked High or Low values that no card can show: always first, and never left out. */
function NotShownFlagged({ count, look }: { count: number; look: Look }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const plain = useLook() && look === 'standard';
  if (count <= 0) return null;
  if (plain) return <View testID="summary-not-shown-flagged"><Banner icon={<View style={{ marginRight: space[3] }}><Icon name="info" /></View>}>{t('summary.notShownFlagged', { count })}</Banner></View>;
  return (
    <View testID="summary-not-shown-flagged" style={{ padding: space[4], borderRadius: radius.md, backgroundColor: c.surfaceContainer, marginBottom: space[3], flexDirection: 'row', alignItems: 'flex-start' }}>
      <View style={{ marginRight: space[2] }}><SummaryGlyph name="info" color={c.onSurface} size={look === 'calm' ? 32 : 24} testID="summary-not-shown-flagged-icon-info" /></View>
      <View style={{ flex: 1 }}><Body look={look}>{t('summary.notShownFlagged', { count })}</Body></View>
    </View>
  );
}

/** Home regions 3 and 4 (STORY-028), Android: the summary of the person Home shows, from a `view` that @fhr/core built. Draws what it is given and nothing else. */
export function SummaryRegion(props: SummaryRegionProps) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const { view: v, look = 'standard', waiting } = props;
  const plain = useLook() && look === 'standard';
  const [focusCode] = useState(() => takeReturnFocus());
  // DF-4 lies over Home, which stays as it was; it is held here so that a new read of the values does not close it
  const [seeing, setSeeing] = useState<{ source: SummarySource; node: unknown } | null>(null);
  const panel = { padding: space[4], borderRadius: radius.md, backgroundColor: c.surfaceContainer, marginBottom: space[3] } as const;
  return (
    <>
    <View testID="summary" style={{ marginBottom: space[4] }}>
      {v.kind === 'loading' ? <LoadingRows on={plain} testID="summary-loading" words={t('summary.loading')}><Body testID="summary-loading" look={look} live="polite">{t('summary.loading')}</Body></LoadingRows> : null}
      {v.kind === 'error' ? (
        <LoadState on={plain} testID="summary-error" retryTestID="summary-retry" onRetry={props.onRetry}>
        <View testID="summary-error" accessibilityRole="alert" style={panel}>
          <Body look={look}>{t('common.loadFailed')}</Body>
          <ActionButton label={t('common.tryAgain')} testID="summary-retry" look={look} onPress={props.onRetry} />
        </View>
        </LoadState>
      ) : null}
      {v.kind === 'offline' ? (
        <LoadState on={plain} offline noticeAbove={props.online === false} testID="summary-offline" retryTestID="summary-retry" onRetry={props.onRetry}>
        <View testID="summary-offline" style={panel}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ marginRight: space[2] }}><SummaryGlyph name="cloud_off" color={c.onSurface} size={look === 'calm' ? 32 : 24} testID="summary-offline-icon-cloud_off" /></View>
            <View style={{ flexShrink: 1 }}><Body look={look}>{t('family.needsConnection')}</Body></View>
          </View>
          {/* Calm with the phone offline says only "Needs a connection": the summary reads again by itself when the connection returns. When the phone says it is online (the read failed
              on a weak signal) that return never comes, so Calm offers "Try again" */}
          {look === 'calm' && !props.online ? null : <ActionButton label={t('common.tryAgain')} testID="summary-retry" look={look} onPress={props.onRetry} />}
        </View>
        </LoadState>
      ) : null}
      {v.kind === 'empty' ? <EmptyPage on={plain} testID="summary-empty" title={t('summary.empty')} calm={<Body testID="summary-empty" look={look}>{look === 'calm' ? t('calm.tab.noResults') : t('summary.empty')}</Body>} /> : null}
      {v.kind === 'empty_read' ? <Body testID="summary-empty-read" look={look}>{t('summary.emptyRead')}</Body> : null}
      {v.kind === 'not_shown' ? (v.flagged > 0 ? <NotShownFlagged count={v.flagged} look={look} /> : <><Body testID="summary-not-shown" look={look}>{t('summary.notShown')}</Body>{props.onOpenReports ? <ActionButton label={t('summary.openReports')} testID="summary-open-reports" look={look} onPress={props.onOpenReports} /> : null}</>) : null}
      {v.kind === 'waiting' ? <NotShownFlagged count={v.flagged ?? 0} look={look} /> : null}
      {v.kind === 'waiting' && plain ? (
        // the quiet line of Home, as when some values are there already (ReviewCard)
        <View testID="summary-waiting">
          {waiting?.canConfirm && waiting.onCheck ? <CheckLine count={v.count} testID="summary-waiting-check" onPress={waiting.onCheck} /> : <Body look="standard">{t('summary.waiting', { count: v.count })}</Body>}
          {!waiting?.canConfirm && waiting?.by ? <Body testID="summary-waiting-by" look="standard">{t('summary.waitingBy', { name: waiting.by })}</Body> : null}
        </View>
      ) : null}
      {v.kind === 'waiting' && !plain ? (
        <View testID="summary-waiting" style={panel}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ marginRight: space[2] }}><SummaryGlyph name="pending_actions" color={c.onSurface} size={look === 'calm' ? 32 : 24} testID="summary-waiting-icon-pending_actions" /></View>
            <View style={{ flexShrink: 1 }}><Body look={look}>{t('summary.waiting', { count: v.count })}</Body></View>
          </View>
          {waiting?.canConfirm && waiting.onCheck ? <ActionButton label={t('summary.waitingCheck', { count: v.count })} testID="summary-waiting-check" look={look} primary onPress={waiting.onCheck} /> : null}
          {!waiting?.canConfirm && waiting?.by ? <Body testID="summary-waiting-by" look={look}>{t('summary.waitingBy', { name: waiting.by })}</Body> : null}
        </View>
      ) : null}
      {v.kind === 'content' ? <Content summary={v.summary} look={look} props={{ ...props, onSee: props.page ? (source, node) => setSeeing({ source, node }) : undefined }} focusCode={focusCode} /> : null}
    </View>
    {seeing && props.page ? props.page(seeing.source, { close: () => setSeeing(null), opener: seeing.node, look, online: props.online !== false }) : null}
    </>
  );
}
