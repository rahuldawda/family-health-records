import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, ScrollView, useWindowDimensions, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { groupButton, inGroups, type CheckAllState, type CheckAllStore } from '@fhr/core';
import { size, space } from '@fhr/ui';
import { BackButton, Banner, Body, Button, Title, useColors, useScale } from '../../kit.tsx';
import { useSide } from '../../look.ts';
import { Text } from '../../text.tsx';
import { focusNode } from '../../upload/focus.ts';
import type { Pictures } from '../pictures.ts';
import { CheckRow, type CheckRowProps, type RowActions } from './CheckRow.tsx';
import type { CheckLayout } from './layout.ts';
import { newlySeen, type Ends, type Place } from './seen.ts';
import { useStrips } from './useStrips.ts';
import { LoadState } from '../../LoadState.tsx';

export interface CheckPageProps {
  state: CheckAllState; store: CheckAllStore; pictures: Pictures; documentId: string; /** "Lab report, 12 Dec 2026". */ report: string; /** "Lab report, 12 Dec 2026. For Lakshmi." */ about: string; online: boolean; layout: CheckLayout; footer: ReactNode;
  onBack: () => void; onFix: (id: string) => void; onPage: (id: string) => void; onMissing: () => void;
  /** "Check one at a time": the screens of STORY-014, at the first row that waits. */
  onOneByOne: () => void;
  onReport: () => void; onRetry: () => void;
}
type Part = 'closely' | 'newTests' | 'clear';
const spoken = (node: unknown) => focusNode({ handleOf: (n) => findNodeHandle(n as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, node);

/** The heading of a group, which the links at the top lead to. */
function SectionHead({ part, words, under, put }: { part: Part; words: string; under?: string; put: (part: Part, at: { y?: number; node?: unknown }) => void }) {
  const c = useColors();
  const sc = useScale();
  return (
    <View onLayout={(e) => put(part, { y: e.nativeEvent.layout.y })} style={{ marginTop: sc.gap.section }}>
      <Text ref={(node) => put(part, { node })} testID={`check-${part}`} accessibilityRole="header" style={{ ...sc.label, fontWeight: '500', color: c.ink }}>{words}</Text>
      {under ? <Text style={{ ...sc.body, color: c.ink2 }}>{under}</Text> : null}
    </View>
  );
}

/**
 * STORY-127 on Android (STORY-134): every waiting value of one report on one page. Rows in doubt come first and are ticked one by one; clearly read rows are ticked in small groups once they were looked at; one button
 * saves. Every row is a direct child of the scrolled content, so where it stands is known and whether it was on the screen can be told.
 */
export function CheckPage(p: CheckPageProps) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const room = useSide();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const { state: s, store, layout } = p;
  const { closely, newTests, clear } = s.rows;
  const order = useMemo(() => [...closely, ...newTests, ...clear].map((r) => r.value), [closely, newTests, clear]);
  const { strips, retry } = useStrips(p.pictures, p.documentId, order, s.values);
  const width = window.width - insets.left - insets.right - 2 * room;
  const waiting = order.filter((v) => !s.gone.has(v.id)).length;
  const ticked = s.ticked.size;

  // ---- which rows were on the screen
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());
  const places = useRef(new Map<string, Place>());
  const ends = useRef(new Map<string, Ends>());
  const view = useRef({ top: 0, height: 0 });
  const now = useRef({ seen, strips });
  useEffect(() => { now.current = { seen, strips }; }, [seen, strips]);
  const look = useCallback(() => {
    const ready = (id: string) => { const x = now.current.strips.get(id); return x !== undefined && x !== 'failed'; };
    const more = newlySeen(places.current, view.current, now.current.seen, ready, ends.current);
    if (more.length > 0) { const next = new Set([...now.current.seen, ...more]); now.current = { ...now.current, seen: next }; setSeen(next); }
  }, []);
  useEffect(() => { look(); }, [strips, look]);
  const onSize = useCallback((e: LayoutChangeEvent) => { view.current.height = e.nativeEvent.layout.height; look(); }, [look]);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => { view.current.top = e.nativeEvent.contentOffset.y; look(); }, [look]);

  const { onFix, onPage } = p;
  const act = useMemo<RowActions>(() => ({
    tick: (id, on) => store.tick([id], on), undo: (id) => store.unmark(id), fix: onFix, page: onPage, retry,
    place: (id, y, h) => { places.current.set(id, { y, h }); look(); },
  }), [store, onFix, onPage, retry, look]);

  // ---- moving about
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const heads = useRef(new Map<Part, { y: number; node: unknown }>());
  const jump = (part: Part) => { const h = heads.current.get(part); if (!h) return; scroll.current?.scrollTo({ y: h.y, animated: false }); setTimeout(() => spoken(h.node), 100); };
  const note = useRef<ComponentRef<typeof Text>>(null);
  const said = useRef(s.noteSeq);
  // after a save the focus goes to the line that says what happened, at the top of what is left
  useEffect(() => {
    if (s.noteSeq === said.current) return;
    said.current = s.noteSeq;
    if (s.note?.k === 'saved' || s.note?.k === 'done') { scroll.current?.scrollTo({ y: 0, animated: false }); setTimeout(() => spoken(note.current), 100); }
  }, [s.noteSeq, s.note]);

  // ---- the save bar stays in its place, but ends the page when it would take more than a fifth of the window
  const [barHeight, setBarHeight] = useState(0);
  const side = { paddingLeft: insets.left + room, paddingRight: insets.right + room };
  const quiet = { ...sc.body, color: c.ink2 } as const;
  const putHead = useCallback((part: Part, at: { y?: number; node?: unknown }) => { heads.current.set(part, { y: 0, node: null, ...heads.current.get(part), ...at }); }, []);
  const heading = (part: Part, words: string, under?: string) => <SectionHead key={`head-${part}`} part={part} words={words} under={under} put={putHead} />;
  const head = (
    <>
      <Title testID="check-title" focus>{s.status === 'ready' && s.note?.k !== 'done' && waiting > 0 ? t('checkAll.title', { count: waiting }) : t('reports.report.checkValues')}</Title>
      <Text testID="check-about" style={{ ...sc.body, color: c.ink }}>{p.about}</Text>
    </>
  );
  const missing = (
    <View style={{ marginTop: sc.gap.section }}>
      <Text accessibilityRole="header" style={{ ...sc.label, fontWeight: '500', color: c.ink }}>{t('checkAll.missing.title')}</Text>
      <Text style={quiet}>{t('checkAll.missing.look')}</Text>
      <Button kind="outlined" testID="check-missing" label={t('checkAll.missing.add')} onPress={p.onMissing} />
    </View>
  );
  const page = (children: ReactNode, bar?: ReactNode) => {
    const stays = bar !== undefined && barHeight - insets.bottom <= window.height / 5;
    return (
      <View testID="check" style={{ flex: 1, backgroundColor: c.surface }}>
        <View style={{ paddingTop: insets.top + space[2], ...side }}><BackButton testID="check-back" onPress={p.onBack} page={p.report} /></View>
        <ScrollView
          ref={scroll} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ paddingTop: space[2], paddingBottom: bar ? space[5] : insets.bottom + space[4], ...side }}
          scrollEventThrottle={100} onLayout={onSize} onScroll={onScroll}
        >
          {head}
          {children}
          {stays ? null : bar}
        </ScrollView>
        {stays ? bar : null}
      </View>
    );
  };
  if (s.status === 'loading') return page(<Body testID="check-loading" live>{t('checkAll.loading')}</Body>);
  if (s.status !== 'ready') return page(<><LoadState words={t('checkAll.loadFailed')} wordsTestID="check-error" retryTestID="check-retry" onRetry={p.onRetry}><Banner error testID="check-error">{t('checkAll.loadFailed')}</Banner><Button kind="outlined" testID="check-retry" label={t('common.tryAgain')} onPress={p.onRetry} /></LoadState>{p.footer}</>);
  if (s.note?.k === 'done') return page(<><Text ref={note} testID="check-done" accessibilityLiveRegion="polite" style={{ ...sc.body, color: c.ink, marginTop: space[4] }}>{t('checkAll.allDone')}</Text><Button kind="primary" testID="check-see-report" label={t('checkAll.seeReport')} onPress={p.onReport} />{missing}{p.footer}</>);
  if (order.length === 0) return page(<><Body testID="check-none" live>{t('checkAll.none')}</Body>{missing}{p.footer}</>);

  const locked = s.saving > 0;
  const common = (v: CheckRowProps['value']) => ({ value: v, form: s.forms.get(v.id), ticked: s.ticked.has(v.id), gone: s.gone.has(v.id), locked, strip: strips.get(v.id), width, layout, act });
  const pictureOf = (id: string): 'loading' | 'ready' | 'failed' => { const x = strips.get(id); return x === undefined ? 'loading' : x === 'failed' ? 'failed' : 'ready'; };
  const live = (rows: readonly { value: { id: string } }[]): number => rows.filter((r) => !s.gone.has(r.value.id)).length;
  const link = (part: Part, n: number, words: string) => (n === 0 ? null : (
    <Pressable testID={`check-jump-${part}`} accessibilityRole="link" accessibilityLabel={words} onPress={() => jump(part)} style={{ minHeight: sc.calm ? size.targetCalm : size.target, justifyContent: 'center' }}><Text style={{ ...sc.body, color: c.ink }}>{words}</Text></Pressable>
  ));
  const problem = s.note?.k === 'partly' ? t('checkAll.partly', { saved: t('checkAll.savedCount', { count: s.note.saved }), kept: t('checkAll.keptCount', { count: s.note.kept }) })
    : s.note?.k === 'failed' ? t('review.saveFailed') : s.note?.k === 'limit' ? t('checkAll.tooMany') : s.note?.k === 'refused' ? t('review.refused') : null;
  const bar = (
    <View testID="check-bar" onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)} style={{ borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface, paddingTop: space[1], paddingBottom: insets.bottom + space[3], ...side }}>
      {problem ? <Text testID="check-problem" accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ ...sc.body, color: c.error, marginTop: space[2] }}>{problem}</Text> : null}
      {p.online ? null : <Text testID="check-offline" accessibilityLiveRegion="polite" style={{ ...sc.body, color: c.ink, marginTop: space[2] }}>{t('checkAll.offline')}</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space[4] }}>
        <Text testID="check-count" accessibilityLiveRegion="polite" style={{ ...sc.body, color: c.ink, flexShrink: 1, marginTop: space[2] }}>{ticked === 0 ? t('checkAll.tickFirst') : [t('checkAll.tickedCount', { count: ticked }), t('checkAll.leftWord', { count: waiting - ticked })].join(' ')}</Text>
        <Button kind="primary" testID="check-save" disabled={ticked === 0 || locked || !p.online} onPress={() => { void store.save(); }} label={locked ? t('checkAll.saving', { count: s.saving }) : ticked === 0 ? t('review.change.save') : t('checkAll.save', { count: ticked })} />
      </View>
    </View>
  );
  const groups = inGroups(clear, layout.group);
  return page(
    [
      <Text key="intro" testID="check-intro" style={quiet}>{t('checkAll.intro')}</Text>,
      s.note?.k === 'saved' ? <Text key="saved" ref={note} testID="check-saved" accessibilityLiveRegion="polite" style={{ ...sc.body, color: c.ink, marginTop: space[3] }}>{t('checkAll.checkedCount', { count: s.note.saved })}</Text> : null,
      <View key="jumps" accessibilityLabel={t('checkAll.jump')} style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space[5], marginTop: space[2] }}>
        {link('closely', live(closely), t('checkAll.jumpClosely', { count: live(closely) }))}
        {link('newTests', live(newTests), t('checkAll.jumpNew', { count: live(newTests) }))}
        {link('clear', live(clear), t('checkAll.jumpClear', { count: live(clear) }))}
      </View>,
      <View key="one" style={{ alignItems: 'flex-start' }}><Button kind="text" flush tight testID="check-one-by-one" label={t('checkAll.oneByOne')} onPress={p.onOneByOne} /></View>,
      ...(closely.length > 0 ? [heading('closely', t('checkAll.closely'), t('checkAll.closelyLine')), ...closely.map((r, i) => <CheckRow key={r.value.id} {...common(r.value)} group="closely" doubt={r.doubt} askSample={r.askSample} tick={r.tick} labels={i === 0} />)] : []),
      ...(newTests.length > 0 ? [heading('newTests', t('checkAll.newTests'), t('checkAll.newTestsLine')), ...newTests.map((r, i) => <CheckRow key={r.value.id} {...common(r.value)} group="newTests" doubt={r.doubt} askSample={r.askSample} tick={r.tick} labels={i === 0} />)] : []),
      ...(groups.length > 0 ? [heading('clear', t('checkAll.clear'))] : []),
      ...groups.flatMap((g, gi) => {
        const from = groups.slice(0, gi).reduce((n, x) => n + x.length, 0) + 1;
        const b = groupButton(g.map((r) => r.value.id), { ticked: s.ticked, forms: s.forms, gone: s.gone, picture: pictureOf, seen: (id) => seen.has(id) });
        const button = (label: string, on: (() => void) | null) => <Button kind="outlined" testID={`check-group-button-${gi + 1}`} label={label} disabled={on === null || locked} onPress={() => on?.()} />;
        return [
          <Text key={`rows-${gi}`} testID={`check-group-rows-${gi + 1}`} style={{ ...quiet, marginTop: gi === 0 ? 0 : sc.gap.section }}>{g.length === 1 ? t('checkAll.rowOf', { n: from }) : t('checkAll.rowsOf', { from, to: from + g.length - 1 })}</Text>,
          // the words of a heading the app does not know stand above its rows: they may say that these are old, or somebody else's
          g[0]!.heading === undefined ? null : <Text key={`printed-${gi}`} testID={`check-group-heading-${gi + 1}`} style={{ ...sc.body, color: c.ink, marginTop: space[2] }}>{t('checkAll.underHeading', { heading: g[0]!.heading })}</Text>,
          ...g.map((r, i) => <CheckRow key={r.value.id} {...common(r.value)} group="clear" tick labels={i === 0} />),
          b ? (
            <View key={`foot-${gi}`}>
              {b.k === 'look' ? null : <Text testID={`check-group-line-${gi + 1}`} accessibilityLiveRegion="polite" style={quiet}>{b.k === 'ticked' ? t('checkAll.groupTicked', { count: b.n }) : t('checkAll.groupSeen')}</Text>}
              {b.k === 'look' ? button(t('checkAll.groupLook', { count: b.n }), null)
                : b.k === 'tick' ? button(b.others ? t('checkAll.groupOthers', { count: b.ids.length }) : t('checkAll.groupAll', { count: b.ids.length }), () => store.tick(b.ids, true))
                  : b.undo.length > 0 ? button(t('checkAll.groupUntick'), () => store.tick(b.undo, false)) : null}
            </View>
          ) : null,
        ];
      }),
      <View key="missing">{missing}</View>,
      <View key="foot">{p.footer}</View>,
    ],
    bar,
  );
}
