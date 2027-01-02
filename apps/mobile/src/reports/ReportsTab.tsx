import { useContext, useEffect, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, ScrollView, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { choosablePeople, everyonePeople, mayAnswerFor, stateFor, UNDATED, type ChoicePerson, type FamilyApi, type PersonChoiceController, type RoleWord } from '@fhr/core';
import { space } from '@fhr/ui';
import { PersonBar, PersonLoadState, WhoseLoaded } from '../person/PersonBar.tsx';
import { usePersonChoice } from '../person/usePersonChoice.ts';
import { Body, Button, Title, useColors, useScale } from '../kit.tsx';
import { useSide } from '../look.ts';
import { useRegular } from '../regular-sizes.tsx';
import { SpokenLine } from '../signs.tsx';
import { IconLine } from './IconLine.tsx';
import { BigButton } from './BigButton.tsx';
import { backTarget, jumpTarget } from './jump.ts';
import { HostScrollContext } from './hostScroll.ts';
import { useReportsList } from './hooks.ts';
import { ReportRow } from './ReportRow.tsx';
import { YearSheet } from './YearSheet.tsx';
import { EmptyPage, LoadingRows, LoadState } from '../LoadState.tsx';

// Decorative marks; the words beside them carry the meaning.
const CLOUD = '\u2601';
const INFO = '\u2139';

export interface ReportsContentProps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  online: boolean;
  choice: PersonChoiceController;
  role: RoleWord | 'loading' | null;
  onOpenReport: (documentId: string) => void;
  /** The way into "Add a report" for roles that may add (Track A, S5-A7); nothing until that PR. */
  addReport?: ReactNode;
  /** Nodes that come first in the scrolling column (the title and person button of the Standard tab). */
  /** The Standard tab: the person button stands first, and "Go to year" beside it. */
  personBar?: boolean;
  lead?: ReactNode[];
  /** `scroll`: this draws its own scrolling column with sticky year headings (Standard); `inline`: the host's own scroll area holds it (Calm). */
  frame: 'scroll' | 'inline';
  /** The report that was open when the person came back: focus returns to its row. */
  returnTo?: string | null;
  /** The "people left out" line went after "Try again": the host puts TalkBack on its page title. */
  onMissingGone?: () => void;
  /** Called once the list has been shown after a Back (the host forgets the return). */
  onReturned?: () => void;
}

const yearWord = (y: string, undated: string): string => (y === UNDATED ? undated : y);

/** DF-1 Reports on Android: the content under the title, shared by the Standard tab and the Calm tab. Every decision is in core (`createReportsList`); this draws what it says. */
export function ReportsContent(p: ReportsContentProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  const insets = useSafeAreaInsets();
  const side = useSide();
  const pc = usePersonChoice(p.choice);
  const list = useReportsList(p.api, p.token, p.choice);
  const kept = useSyncExternalStore(list.subscribe, list.state, list.state);
  const [sheet, setSheet] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const rows = useRef(new Map<string, ComponentRef<typeof Pressable> | null>());
  const heads = useRef(new Map<string, { node: ComponentRef<typeof Text> | null }>());
  const groupY = useRef(new Map<string, { y: number; height: number }>());
  // Calm draws the list inside its host's scroll area: that area is scrolled, and every position in the list is offset by where the list starts in it (null: not laid out yet).
  const host = useContext(HostScrollContext);
  const listY = useRef<number | null>(null);
  const inline = p.frame === 'inline';
  const scroller = () => (inline ? host?.ref.current : scroll.current);
  const origin = (): number | null => (!inline ? 0 : host && host.top !== null && listY.current !== null ? host.top + listY.current : null);

  const resolved = pc.status === 'ready' ? p.choice.resolve('reports') : null;
  const personId = resolved?.personId ?? null;
  const everyone = resolved?.everyone === true;
  const ids = everyone ? everyonePeople(pc.people).map((x) => x.id) : personId ? [personId] : null;
  const scopeKey = resolved ? (everyone ? `everyone:${ids?.join(',')}` : `person:${personId}`) : null;
  // Someone whose status is unknown is left out of "Everyone", and the list says so: it names nobody and gives no number (STORY-058).
  const leftOut = everyone && everyonePeople(pc.people).length < choosablePeople(pc.people).length;
  // After "Try again": say that it is loading, and when the line goes, put TalkBack focus to the page title. A read nobody asked for does neither.
  const asked = useRef(false);
  const [pressed, setPressed] = useState(false);
  if (pressed && resolved && !leftOut) setPressed(false);
  const retrying = leftOut && pressed && pc.refresh === 'loading';
  const tryAgain = () => { asked.current = true; setPressed(true); void p.choice.refreshPeople(); };
  useEffect(() => {
    if (!asked.current || leftOut || !resolved) return;
    asked.current = false;
    if (everyone) p.onMissingGone?.();
  }, [leftOut, resolved, everyone]); // eslint-disable-line react-hooks/exhaustive-deps
  const st = stateFor(kept, scopeKey);
  const { load } = list;
  // The kept list is used only when the person comes Back from a report they opened from it; every other way into the tab reads the reports again (a report added meanwhile shows).
  const keep = useRef(!!p.returnTo);
  const { onReturned } = p;
  useEffect(() => {
    if (!scopeKey || !ids) return;
    const reload = !keep.current;
    keep.current = false;
    void load({ profileIds: ids, key: scopeKey }, reload);
    onReturned?.();
  }, [scopeKey, load]); // eslint-disable-line react-hooks/exhaustive-deps

  const wasOnline = useRef(p.online);
  useEffect(() => {
    const returned = p.online && !wasOnline.current;
    wasOnline.current = p.online;
    if (returned && (st.status === 'offline' || st.older === 'offline')) void list.retry();
    if (returned && leftOut) void p.choice.refreshPeople();
  }, [p.online, st.status, st.older, list, leftOut, p.choice]);

  const focusNode = (n: ComponentRef<typeof Text> | ComponentRef<typeof Pressable> | null | undefined) => {
    const h = n ? findNodeHandle(n) : null;
    if (h) setTimeout(() => AccessibilityInfo.setAccessibilityFocus(h), 100);
  };
  // After "Show older reports": the first new row. After a year is chosen: scroll to its heading and focus it. Back from a report: its row.
  const seen = useRef(st.focus.seq);
  // The chosen year, kept until its heading (and, in Calm, the list) has a position: older years arrive together with the focus, before they are laid out. Then one scroll and focus.
  const jumpTo = useRef<string | null>(null);
  const tryJump = () => {
    const year = jumpTo.current;
    const top = origin();
    const y = year === null ? null : jumpTarget(groupY.current, year);
    if (year === null || y === null || top === null) return;
    jumpTo.current = null;
    scroller()?.scrollTo({ y: top + y, animated: false });
    focusNode(heads.current.get(year)?.node);
  };
  // a list that is read again (another person) has neither the old positions nor the old choice
  useEffect(() => { if (st.status !== 'ready') { jumpTo.current = null; groupY.current.clear(); } }, [st.status]);
  useEffect(() => {
    if (st.focus.seq === seen.current) return;
    seen.current = st.focus.seq;
    const f = st.focus.target;
    if (!f) return;
    if (f.kind === 'row') focusNode(rows.current.get(f.id));
    else { jumpTo.current = f.year; tryJump(); }
  }, [st.focus]); // eslint-disable-line react-hooks/exhaustive-deps
  // Back from a report: the list is still loaded (it is kept for the session); once the row, its year's heading and (Calm) the list itself have been laid out, in any order, scroll to the row and put TalkBack on it.
  const back = useRef(p.returnTo ?? null);
  const backRowY = useRef<number | null>(null);
  const tryBack = () => {
    const id = back.current;
    const rowY = backRowY.current;
    const top = origin();
    const year = st.groups.find((g) => g.docs.some((d) => d.id === id))?.year;
    const head = year === undefined ? undefined : groupY.current.get(year);
    if (!id || rowY === null || top === null || !head) return;
    back.current = null;
    scroller()?.scrollTo({ y: backTarget(top + rowY, head.height), animated: false });
    focusNode(rows.current.get(id));
  };
  const onRowLayout = (id: string, y: number) => {
    if (back.current !== id) return;
    backRowY.current = y;
    tryBack();
  };
  useEffect(() => { tryBack(); tryJump(); }, [host?.top]); // eslint-disable-line react-hooks/exhaustive-deps

  const names = new Map<string, ChoicePerson>(pc.people.map((x) => [x.id, x]));
  const own = pc.people.find((x) => x.id === personId);
  const undated = t('reports.group.undated');
  const body = sc.body;
  const nodes: ReactNode[] = [...(p.lead ?? [])];
  // the look: "Go to year" is words at the right end of the person's line; the list begins right below
  const beside = p.personBar === true && sc.look;
  const years = pc.status === 'ready' && st.status === 'ready' && st.years.length >= 2;
  if (beside) nodes.push(
    <View key="bar" style={{ marginBottom: space[2] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[3] }}>
        <PersonBar choice={p.choice} tab="reports" everyone online={p.online} part="button" />
        {years ? <Button kind="text" flush tight testID="reports-go-year" label={t('reports.goToYear')} onPress={() => setSheet(true)} /> : null}
      </View>
      <PersonBar choice={p.choice} tab="reports" online={p.online} part="notices" />
    </View>,
  );
  else if (p.personBar) nodes.push(<PersonBar key="bar" choice={p.choice} tab="reports" everyone online={p.online} />);
  const sticky: number[] = [];
  const push = (n: ReactNode) => { nodes.push(n); };
  const missing = leftOut ? (
    <View key="some" testID="reports-some-missing" accessibilityLiveRegion="polite" style={{ marginVertical: space[3] }}>
      <IconLine icon={INFO} name={p.online ? 'info' : 'offline'} style={[body, { color: c.onSurface }]}>{p.online ? t('reports.someMissing') : t('reports.someMissingOffline')}</IconLine>
      {p.online ? <Button kind="outlined" testID="reports-some-missing-retry" label={t('common.tryAgain')} onPress={tryAgain} /> : null}
      {retrying ? <Text testID="reports-some-missing-loading" style={[body, { color: c.onSurface }]}>{t('reports.loading')}</Text> : null}
    </View>
  ) : null;

  if (pc.status === 'error') push(<PersonLoadState key="pls" choice={p.choice} online={p.online} calm={sc.calm} />);
  else if (pc.status === 'loading' || st.status === 'loading') push(<LoadingRows key="load" testID="reports-loading" words={t('reports.loading')}><Text testID="reports-loading" accessibilityLiveRegion="polite" style={[body, { color: c.onSurface }]}>{t('reports.loading')}</Text></LoadingRows>);
  else if (st.status === 'empty') {
    const none = everyone || !own || own.isYou ? t('reports.empty') : t('reports.emptyFor', { name: own.name });
    push(missing ?? <EmptyPage key="empty" testID="reports-empty" title={none} calm={<Text testID="reports-empty" style={[body, { color: c.onSurface, marginBottom: space[4] }]}>{none}</Text>} />);
    if (p.role === 'viewer') push(<Text key="viewer" testID="reports-empty-viewer" style={[body, { color: c.onSurfaceVariant }]}>{t('reports.emptyViewer')}</Text>);
  } else if (st.status === 'error') {
    push(
      <LoadState key="err" testID="reports-error" retryTestID="reports-retry" onRetry={() => void list.retry()}>
        <View testID="reports-error" accessibilityRole="alert">
          <Body>{t('common.loadFailed')}</Body>
          <Button kind="primary" testID="reports-retry" label={t('common.tryAgain')} onPress={() => void list.retry()} />
        </View>
      </LoadState>,
    );
  } else if (st.status === 'offline') {
    push(
      <LoadState key="off" offline noticeAbove={!p.online} testID="reports-offline" retryTestID="reports-retry" onRetry={() => void list.retry()}>
        <View testID="reports-offline" accessibilityLiveRegion="polite">
          <IconLine icon={CLOUD} style={[body, { color: c.onSurface, fontWeight: '700' }]}>{t('family.needsConnection')}</IconLine>
          <Button kind="primary" testID="reports-retry" label={t('common.tryAgain')} onPress={() => void list.retry()} />
        </View>
      </LoadState>,
    );
  } else {
    const cl = st.count;
    const countText = !cl ? '' : cl.kind === 'all' ? t('reports.countAll', { count: cl.total }) : cl.kind === 'one' ? t('reports.countOne', { year: yearWord(cl.from ?? '', undated), count: cl.older }) : t('reports.countRange', { from: yearWord(cl.from ?? '', undated), to: yearWord(cl.to ?? '', undated), count: cl.older });
    if (!beside && st.years.length >= 2) push(<Button key="goyear" kind="outlined" testID="reports-go-year" label={t('reports.goToYear')} onPress={() => setSheet(true)} />);
    if (missing) push(missing); // never an empty child: the scroll view drops it, and the pinned headings are counted by position
    if (!(leftOut && cl?.kind === 'all')) push(<SpokenLine key="count" testID="reports-count">{countText}</SpokenLine>);
    for (const g of st.groups) {
      sticky.push(nodes.length);
      push(
        <View key={`h-${g.year}`} testID={`reports-group-${g.year}`} onLayout={(e) => { groupY.current.set(g.year, { y: e.nativeEvent.layout.y, height: e.nativeEvent.layout.height }); tryBack(); tryJump(); }} style={{ backgroundColor: c.surface }}>
          <Text
            ref={(n) => { heads.current.set(g.year, { node: n }); }}
            accessibilityRole="header" testID={`reports-year-${g.year}`} style={sc.look ? { ...sc.small, color: c.ink3, marginTop: space[5], marginBottom: space[1] } : [sc.calm ? sc.title : sc.heading, { color: c.onSurface, fontWeight: '700', marginTop: space[3], marginBottom: space[1] }]}
          >{yearWord(g.year, undated)}</Text>
        </View>,
      );
      for (const r of g.docs) push(<ReportRow key={r.id} ref={(n) => { rows.current.set(r.id, n); }} r={r} person={names.get(r.profileId)?.name ?? null} showPerson={everyone} canCheck={mayAnswerFor(p.role === 'loading' ? null : p.role, r.profileId, pc.people.find((x) => x.isYou)?.id ?? null)} onOpen={p.onOpenReport} onRowLayout={onRowLayout} />);
    }
    if (st.older === 'loading') push(<Text key="ol" testID="reports-older-loading" accessibilityLiveRegion="polite" style={[body, { color: c.onSurface }]}>{t('reports.olderLoading')}</Text>);
    if (st.older === 'error') {
      push(
        <LoadState key="oe" testID="reports-older-error" retryTestID="reports-older-retry" onRetry={() => void list.retry()}>
          <View testID="reports-older-error" accessibilityRole="alert">
            <Body>{t('common.loadFailed')}</Body>
            <Button kind="primary" testID="reports-older-retry" label={t('common.tryAgain')} onPress={() => void list.retry()} />
          </View>
        </LoadState>,
      );
    }
    if (st.older === 'offline') {
      push(
        <LoadState key="oo" offline noticeAbove={!p.online} testID="reports-older-offline" retryTestID="reports-older-retry" onRetry={() => void list.retry()}>
          <View testID="reports-older-offline" accessibilityLiveRegion="polite">
            <IconLine icon={CLOUD} style={[body, { color: c.onSurface, fontWeight: '700' }]}>{t('family.needsConnection')}</IconLine>
            <Button kind="primary" testID="reports-older-retry" label={t('common.tryAgain')} onPress={() => void list.retry()} />
          </View>
        </LoadState>,
      );
    }
    if (st.hasMore && st.older === 'idle') push(<BigButton key="older" testID="reports-older" label={cl && cl.kind !== 'all' ? t('reports.showOlderCount', { count: cl.older }) : t('reports.showOlder')} onPress={() => void list.showOlder()} />);
  }
  if (p.addReport) push(<View key="add">{p.addReport}</View>);
  const sheetEl = sheet ? <YearSheet years={st.years} current={st.groups[0]?.year ?? null} onPick={(y) => { setSheet(false); void list.goToYear(y); }} onClose={() => setSheet(false)} /> : null;

  // `reports-list` is the scrolling list itself, and only once the first page has loaded (never while loading, empty, failed or offline).
  const listId = pc.status === 'ready' && st.status === 'ready' ? 'reports-list' : undefined;
  if (p.frame === 'inline') return <>{listId ? <View testID={listId} collapsable={false} onLayout={(e) => { listY.current = e.nativeEvent.layout.y; tryBack(); tryJump(); }}>{nodes}</View> : nodes}{sheetEl}</>;
  return (
    // the status bar's height is outside the scroll view, so a pinned year heading stays below it
    <View style={{ flex: 1, backgroundColor: c.surface, paddingTop: insets.top }}>
      <ScrollView
        ref={scroll} testID={listId} stickyHeaderIndices={sticky}
        contentContainerStyle={{ paddingTop: reg.gap.top, paddingBottom: insets.bottom + space[4] + (p.addReport ? 96 : 0), paddingLeft: insets.left + side, paddingRight: insets.right + side }}
      >
        {nodes}
      </ScrollView>
      {sheetEl}
    </View>
  );
}

/** The Standard Reports tab (DF-1): the person button, the title, the list. */
export function ReportsTab(p: Omit<ReportsContentProps, 'frame' | 'lead' | 'role'> & { role: RoleWord | 'loading' | null }) {
  const { t } = useTranslation();
  const [titleFocus, setTitleFocus] = useState(0);
  const lead: ReactNode[] = [
    <WhoseLoaded key="loaded" choice={p.choice} />,
    <Title key="title" root named testID="reports-title" focusKey={titleFocus}>{t('reports.title')}</Title>,
  ];
  return <ReportsContent {...p} frame="scroll" lead={lead} personBar onMissingGone={() => setTitleFocus((n) => n + 1)} />;
}
