import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { REVIEW_CONFIG, log, padHighlight } from '@fhr/core';
import { radius, space } from '@fhr/ui';
import { Icon } from '../../Icon.tsx';
import { Button, useColors, useScale } from '../../kit.tsx';
import { PageImage } from '../../pages/PageImage.tsx';
import { Text } from '../../text.tsx';
import type { Pictures } from '../pictures.ts';

const STEPS = REVIEW_CONFIG.zoomSteps;
type Box = { x: number; y: number; w: number; h: number };
const pct = (n: number): `${number}%` => `${Math.round(n * 10000) / 100}%`;

/** One page of the report for "Add a missing value": a tick beside each row that is in the app (`inApp`), the frame round the row the person pressed (`row`), Bigger and Smaller, and Previous and Next through the report. */
export function PagePicture(p: { id: string; pictures: Pictures; documentId: string; pageNo: number; pages: number | null; row: Box | null; inApp: readonly Box[]; onRow: (box: Box | null) => void; onPage: (pageNo: number) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const [retry, setRetry] = useState(0);
  const [made, setMade] = useState<{ key: string; page: { uri: string; privateDir: string } | null } | null>(null);
  const [step, setStep] = useState(0);
  const [width, setWidth] = useState(0);
  const [sheet, setSheet] = useState({ w: 0, h: 0 });
  const { pictures, documentId, pageNo } = p;
  const key = `${pageNo}:${retry}`;
  useEffect(() => {
    let live = true;
    pictures.wholePage(documentId, pageNo).then((page) => { if (live) setMade({ key, page }); }, () => { log('review_crop_failed'); if (live) setMade({ key, page: null }); });
    return () => { live = false; };
  }, [pictures, documentId, pageNo, key]);
  const page = made?.key === key ? made.page : undefined;
  const go = (n: number) => { setStep(0); p.onPage(n); };
  const press = (x: number, y: number) => { if (sheet.w > 0 && sheet.h > 0) pictures.rowAt(documentId, pageNo, x / sheet.w, y / sheet.h).then(p.onRow, () => undefined); };
  const small = (testID: string, label: string, off: boolean, onPress: () => void) => <Button kind="outlined" compact tight testID={testID} label={label} disabled={off} onPress={onPress} />;
  return (
    <View onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))} style={{ marginTop: space[3] }}>
      {page === undefined ? <Text testID={`${p.id}-loading`} accessibilityLiveRegion="polite" style={{ ...sc.body, color: c.ink2, paddingVertical: space[6] }}>{t('review.crop.loading')}</Text> : null}
      {page === null ? (
        <View>
          <Text testID={`${p.id}-failed`} accessibilityLiveRegion="polite" style={{ ...sc.body, color: c.ink }}>{t('checkAll.pictureFailed')}</Text>
          {small(`${p.id}-retry`, t('common.tryAgain'), false, () => setRetry((n) => n + 1))}
        </View>
      ) : null}
      {page && width > 0 ? (
        <ScrollView horizontal testID={p.id} accessibilityLabel={t('review.page.region', { n: pageNo, total: p.pages ?? pageNo })} style={{ borderRadius: radius.mark, borderWidth: 1, borderColor: c.edge }}>
          <View style={{ width: width * (STEPS[step] ?? 1) }}>
            <PageImage uri={page.uri} privateDir={page.privateDir} alt={t('review.page.altUndated', { n: pageNo })} highlight={p.row ? padHighlight(p.row, 0.3, 0.005) : undefined} />
            {/* over the whole picture, so that where it was pressed is a place on the page */}
            <Pressable testID={`${p.id}-press`} accessible={false} importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} onLayout={(e) => setSheet({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} onPress={(e) => press(e.nativeEvent.locationX, e.nativeEvent.locationY)}>
              {p.inApp.map((b) => (
                <View key={`${b.x} ${b.y}`} testID={`${p.id}-tick`} pointerEvents="none" style={{ position: 'absolute', left: pct(Math.max(0, b.x - 0.055)), top: pct(b.y + b.h / 2), marginTop: -8, width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}><Icon name="check" small color={c.onAccent} /></View>
              ))}
            </Pressable>
          </View>
        </ScrollView>
      ) : null}
      {page ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2], marginTop: space[2] }}>
          {small(`${p.id}-bigger`, t('review.crop.bigger'), step >= STEPS.length - 1, () => setStep((s) => Math.min(STEPS.length - 1, s + 1)))}
          {small(`${p.id}-smaller`, t('review.crop.smaller'), step <= 0, () => setStep((s) => Math.max(0, s - 1)))}
          {p.pages !== null && p.pages > 1 ? (
            <>
              {small(`${p.id}-prev`, t('checkAll.previous'), pageNo <= 1, () => go(pageNo - 1))}
              {small(`${p.id}-next`, t('checkAll.next'), pageNo >= p.pages, () => go(pageNo + 1))}
            </>
          ) : null}
          {p.pages !== null ? <Text testID={`${p.id}-number`} accessibilityLiveRegion="polite" style={{ ...sc.small, color: c.ink2 }}>{t('checkAll.pageOf', { n: pageNo, total: p.pages })}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}
