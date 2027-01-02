// UP-5 Your pages (several photos, design C): one tile per photo in the picked order, each one element for TalkBack ("Page 2 of 3"), a small sheet to move or delete the open page, Add another page, and Done pinned after the
// scroll content. No drag handle and no "make one report" switch: the pages are one report, in this order.
import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, findNodeHandle, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Text } from '../text.tsx';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { UploadFrame } from './frame.tsx';
import { Button, Sheet, Title, useColors, useScale, type Scale } from '../kit.tsx';
import { PageImage } from '../pages/PageImage.tsx';
import { focusNode } from './focus.ts';
import { useRegular, useRadius } from '../regular-sizes.tsx';

export interface UploadPage { id: string; src: string; state?: 'loading' | 'failed' }
export interface UploadPagesProps {
  pages: UploadPage[]; openPage: number | null; look?: Scale; privateDir: string;
  onOpen: (n: number) => void; onMoveEarlier: (n: number) => void; onMoveLater: (n: number) => void; onDelete: (n: number) => void; onAddPage: () => void; onDone: () => void; onCancel?: () => void;
  /** The note "Page n removed. Undo", drawn in the footer above Done so it never covers it. */
  note?: ReactNode;
  /** After a move: the page (1-based) whose tile takes TalkBack focus, and a counter that changes with each move. */
  focusPage?: { n: number; key: number } | null;
}

function Tile({ n, total, page, privateDir, wide, onOpen, focusKey }: { n: number; total: number; page: UploadPage; privateDir: string; wide: boolean; onOpen: () => void; focusKey?: number }) {
  const radius = useRadius();
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const reg = useRegular(sc.calm);
  const of = t('upload.pageOf', { n, total });
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  useEffect(() => { if (focusKey) focusNode({ handleOf: (x) => findNodeHandle(x as never) ?? null, setFocus: (h) => AccessibilityInfo.setAccessibilityFocus(h) }, ref.current); }, [focusKey]);
  // A width and not flexBasis, which would stay as it was when the text size changes (see the tab bar in kit.tsx).
  return (
    <Pressable ref={ref} accessibilityRole="button" accessibilityLabel={of} testID={`upload-page-${n}`} onPress={onOpen} style={[styles.tile, { borderRadius: radius.md }, { width: wide ? '100%' : '48%', borderColor: c.outlineVariant, minHeight: reg.row }, sc.look ? { padding: 0, borderWidth: 0 } : null]}>
      <View importantForAccessibility="no-hide-descendants">
        {/* the look: the page itself has the fine line, and its words stand under it */}
        <View style={sc.look ? { borderWidth: 1, borderColor: c.edge, borderRadius: 4, overflow: 'hidden', minHeight: reg.row, justifyContent: 'center', ...(page.state === 'failed' || page.state === 'loading' ? { padding: space[2] } : null) } : null}>
        {page.state === 'failed' ? <Text style={[sc.body, { color: c.onSurfaceVariant }]}>{t('upload.pageUnavailable')}</Text>
          : page.state === 'loading' ? <Text style={[sc.body, { color: c.onSurfaceVariant }]}>{t('upload.pageLoading', { n })}</Text>
          : <PageImage uri={page.src} alt={of} privateDir={privateDir} />}
        </View>
        <Text style={[sc.label, { color: c.onSurface }, sc.look ? { ...sc.body, marginTop: space[2] } : null]}>{t('upload.pageLabel', { n })}</Text>
      </View>
    </Pressable>
  );
}

export function UploadPages(p: UploadPagesProps) {
  const { t } = useTranslation();
  const { fontScale, width } = useWindowDimensions();
  const wide = fontScale >= 1.5 || width < 360; // one column at large text and on narrow screens
  const total = p.pages.length;
  const open = p.openPage;
  return (
    <UploadFrame
      onBack={p.onCancel} look={p.look} testID="upload-pages"
      footer={<>{p.note}<Button kind="primary" testID="upload-pages-done" label={t('upload.done')} onPress={p.onDone} />{p.onCancel ? <Button kind="text" testID="upload-cancel" label={t('upload.cancel')} onPress={p.onCancel} /> : null}</>}
    >
      <Title focus testID="upload-pages-title">{t('upload.pagesTitle')}</Title>
      <View style={styles.grid}>
        {p.pages.map((page, i) => <Tile key={page.id} n={i + 1} total={total} page={page} privateDir={p.privateDir} wide={wide} onOpen={() => p.onOpen(i + 1)} focusKey={p.focusPage?.n === i + 1 ? p.focusPage.key : undefined} />)}
      </View>
      <Button kind="outlined" testID="upload-add-page" label={t('upload.addPage')} onPress={p.onAddPage} />
      {open !== null && open >= 1 && open <= total ? (
        <Sheet onClose={() => p.onOpen(0)}>
          <Title focus>{t('upload.pageLabel', { n: open })}</Title>
          {open > 1 ? <Button kind="outlined" testID="upload-page-earlier" label={t('upload.earlier')} onPress={() => p.onMoveEarlier(open)} /> : null}
          {open < total ? <Button kind="outlined" testID="upload-page-later" label={t('upload.later')} onPress={() => p.onMoveLater(open)} /> : null}
          <Button kind="outlined" danger testID="upload-page-delete" label={t('upload.deletePage')} onPress={() => p.onDelete(open)} />
          <Button kind="text" testID="upload-page-sheet-cancel" label={t('upload.cancel')} onPress={() => p.onOpen(0)} />
        </Sheet>
      ) : null}
    </UploadFrame>
  );
}
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space[3] },
  tile: { padding: space[2], borderWidth: 2 },
});
