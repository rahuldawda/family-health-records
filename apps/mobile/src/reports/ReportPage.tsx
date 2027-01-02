import { useRef, useState } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { ZOOM_STEPS } from '@fhr/core';
import { space } from '@fhr/ui';
import { DisclaimerFooter } from '../DisclaimerFooter.tsx';
import { DocumentUpdateApp } from '../DocumentUpdateApp.tsx';
import { BackButton, Body, Button, Screen, Title, useColors, useScale } from '../kit.tsx';
import { PageImage, type PageHighlight } from '../pages/PageImage.tsx';
import { StatusChip } from '../RangeStatus.tsx';
import { Pill } from './Pill.tsx';

export type PageState = { k: 'loading' } | { k: 'ready'; uri: string; privateDir: string } | { k: 'error' | 'offline' | 'limit' | 'gone' | 'update' };

export interface ReportPageProps {
  pageNo: number;
  /** Null until the report says how many pages it has. */
  pageCount: number | null;
  /** The report line's parts (the type word as shown), or null while the report is read. */
  report: { typeWord: string; isLab: boolean; date: string | null; person: string } | null;
  /** The row asked for, when the value is one of this report's: its page and box. A value with no box has `box: null`. */
  row: { name: string; pageNo: number; box: PageHighlight | null; /** A person added it: the app did not read it from this page. */ typed?: boolean } | null;
  state: PageState;
  zoom: number;
  onBack: () => void;
  onZoom: (by: 1 | -1) => void;
  onPage: (pageNo: number) => void;
  onRetry: () => void;
}

/** How far below the top of the screen the framed row is put. */
const ROW_AT = 120;

/** DF-4 Report page on Android (S5-B10, STORY-015 AC2, AC3): one stored page with the value's row framed, bigger and smaller, and the pages before and after. It draws; the host reads. */
export function ReportPage(p: ReportPageProps) {
  const { t } = useTranslation();
  const sc = useScale();
  const c = useColors();
  const pressed = useRef(false); // once the person presses a page control the screen stays where they have it, as on the web
  const down = useRef<ScrollViewInstance>(null);
  const across = useRef<ScrollViewInstance>(null);
  const top = useRef(0);
  const [width, setWidth] = useState(0);
  const total = p.pageCount;
  const onRowPage = p.row !== null && p.row.pageNo === p.pageNo;
  const box = onRowPage ? p.row!.box : null;
  const scale = ZOOM_STEPS[p.zoom] ?? 1;
  const title = total ? t('reports.page.title', { n: p.pageNo, total }) : t('reports.page.titleOnly', { n: p.pageNo });
  const n = { n: p.pageNo, total: total ?? p.pageNo };
  const altBase = p.report?.date
    ? p.report.isLab ? t('reports.page.altLab', { ...n, date: p.report.date }) : t('reports.page.altOther', { ...n, date: p.report.date })
    : t('review.page.region', n);
  const alt = onRowPage ? t('reports.page.altRow', { page: altBase, test: p.row!.name }) : altBase;
  const back = <BackButton testID="report-page-back" onPress={p.onBack} />;
  const footer = <DisclaimerFooter mode={sc.calm ? 'calm' : 'standard'} />;
  // STORY-057 AC5: a file of a version this build cannot read. The message, with its own Back, takes the page's place (as on the report).
  if (p.state.k === 'update') return <Screen><Title testID="report-page-title" focus>{title}</Title><DocumentUpdateApp onBack={p.onBack} />{footer}</Screen>;
  const atFirst = p.pageNo <= 1;
  const atLast = total !== null && p.pageNo >= total;
  const group = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, alignItems: 'center' as const, gap: space[3], marginBottom: space[2] };
  // the framed row is brought into view while the page first shows (again when the picture reports its real height), never after a press: at once, never animated
  const showRow = (height: number) => {
    if (!box || pressed.current) return;
    down.current?.scrollTo({ y: Math.max(0, top.current + box.y * height - ROW_AT), animated: false });
    across.current?.scrollTo({ x: Math.max(0, box.x * width * scale - space[4]), animated: false });
  };
  return (
    <Screen header={back} scrollRef={down}>
      <Title testID="report-page-title" focus>{title}</Title>
      {p.report ? <Body testID="report-page-report">{p.report.date ? t('reports.page.report', { type: p.report.typeWord, date: p.report.date, name: p.report.person }) : t('reports.page.reportUndated', { type: p.report.typeWord, name: p.report.person })}</Body> : null}
      {onRowPage && box ? <Pill icon={'\u25CE'} testID="report-page-row">{t('reports.page.row', { test: p.row!.name })}</Pill> : null}
      {onRowPage && !box ? <Body testID="report-page-nobox">{t('reports.page.nobox')}</Body> : null}
      {onRowPage && p.row!.typed ? <StatusChip kind="typed" size={sc.calm ? 'calm' : 'standard'} testId="report-page" /> : null}
      <View style={group}>
        <Button kind="outlined" testID="report-page-bigger" label={t('review.crop.bigger')} disabled={p.zoom >= ZOOM_STEPS.length - 1} onPress={() => { pressed.current = true; p.onZoom(1); }} />
        <Button kind="outlined" testID="report-page-smaller" label={t('review.crop.smaller')} disabled={p.zoom <= 0} onPress={() => { pressed.current = true; p.onZoom(-1); }} />
        {/* the buttons' own margins, so the words sit on the buttons' middle line */}
        <Text testID="report-page-size" accessibilityLiveRegion="polite" style={[sc.body, { color: c.onSurface, marginTop: space[4], marginBottom: 0 }]}>{t('reports.page.size', { percent: Math.round(scale * 100) })}</Text>
      </View>
      {total !== null && total > 1 ? (
        <View style={group}>
          <Button kind="outlined" testID="report-page-prev" label={t('review.page.prev')} disabled={atFirst} onPress={() => { pressed.current = true; p.onPage(p.pageNo - 1); }} />
          <Button kind="outlined" testID="report-page-next" label={t('review.page.next')} disabled={atLast} onPress={() => { pressed.current = true; p.onPage(p.pageNo + 1); }} />
        </View>
      ) : null}
      {p.state.k === 'loading' ? <Body testID="report-page-loading" live>{t('reports.page.loading')}</Body> : null}
      {p.state.k === 'ready' ? (
        <View testID="report-page-region" onLayout={(e) => { top.current = e.nativeEvent.layout.y; setWidth(e.nativeEvent.layout.width); }}>
          <ScrollView ref={across} horizontal>
            <View style={{ width: width ? width * scale : undefined }} onLayout={(e) => showRow(e.nativeEvent.layout.height)}>
              <PageImage uri={p.state.uri} privateDir={p.state.privateDir} alt={alt} highlight={box} />
            </View>
          </ScrollView>
        </View>
      ) : null}
      {p.state.k === 'error' ? <View accessibilityRole="alert"><Body testID="report-page-error">{t('reports.page.failed')}</Body></View> : null}
      {p.state.k === 'offline' ? <View testID="report-page-offline" accessibilityLiveRegion="polite"><Body>{t('family.needsConnection')}</Body><Body muted>{t('person.offlineHelp')}</Body></View> : null}
      {p.state.k === 'limit' ? <View accessibilityRole="alert"><Body testID="report-page-limit">{t('reports.report.openLimit')}</Body></View> : null}
      {p.state.k === 'gone' ? <Body testID="report-page-gone">{t('reports.report.gone')}</Body> : null}
      {p.state.k === 'error' || p.state.k === 'offline' ? <Button kind="primary" testID="report-page-retry" label={t('common.tryAgain')} onPress={p.onRetry} /> : null}
      {footer}
    </Screen>
  );
}
