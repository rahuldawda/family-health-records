// UP-5 Your pages (several photos, design C): one tile per photo in the picked order, each one element for TalkBack ("Page 2 of 3"), a small sheet to move or delete the open page, Add another page, and Done pinned after the
// scroll content. No drag handle and no "make one report" switch: the pages are one report, in this order.
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { radius, space } from '@fhr/ui';
import { UploadFrame } from './frame.tsx';
import { Button, Sheet, Title, useColors, useScale, type Scale } from '../kit.tsx';
import { PageImage } from '../pages/PageImage.tsx';

export interface UploadPage { id: string; src: string; state?: 'loading' | 'failed' }
export interface UploadPagesProps {
  pages: UploadPage[]; openPage: number | null; look?: Scale; privateDir: string;
  onOpen: (n: number) => void; onMoveEarlier: (n: number) => void; onMoveLater: (n: number) => void; onDelete: (n: number) => void; onAddPage: () => void; onDone: () => void;
}

function Tile({ n, total, page, privateDir, wide, onOpen }: { n: number; total: number; page: UploadPage; privateDir: string; wide: boolean; onOpen: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const of = t('upload.pageOf', { n, total });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={of} testID={`upload-page-${n}`} onPress={onOpen} style={[styles.tile, { flexBasis: wide ? '100%' : '48%', borderColor: c.outlineVariant, minHeight: 72 }]}>
      <View importantForAccessibility="no-hide-descendants">
        {page.state === 'failed' ? <Text style={[sc.body, { color: c.onSurfaceVariant }]}>{t('upload.pageUnavailable')}</Text>
          : page.state === 'loading' ? <Text style={[sc.body, { color: c.onSurfaceVariant }]}>{t('upload.pageLoading', { n })}</Text>
          : <PageImage uri={page.src} alt={of} privateDir={privateDir} />}
        <Text style={[sc.label, { color: c.onSurface }]}>{t('upload.pageLabel', { n })}</Text>
      </View>
    </Pressable>
  );
}

export function UploadPages(p: UploadPagesProps) {
  const { t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const wide = fontScale >= 1.5; // one column at large text and on narrow screens
  const total = p.pages.length;
  const open = p.openPage;
  return (
    <UploadFrame
      look={p.look} testID="upload-pages"
      footer={<Button kind="primary" testID="upload-pages-done" label={t('upload.done')} onPress={p.onDone} />}
    >
      <Title focus testID="upload-pages-title">{t('upload.pagesTitle')}</Title>
      <View style={styles.grid}>
        {p.pages.map((page, i) => <Tile key={page.id} n={i + 1} total={total} page={page} privateDir={p.privateDir} wide={wide} onOpen={() => p.onOpen(i + 1)} />)}
      </View>
      <Button kind="outlined" testID="upload-add-page" label={t('upload.addPage')} onPress={p.onAddPage} />
      {open !== null && open >= 1 && open <= total ? (
        <Sheet onClose={() => p.onOpen(0)}>
          <Title focus>{t('upload.pageLabel', { n: open })}</Title>
          {open > 1 ? <Button kind="outlined" testID="upload-page-earlier" label={t('upload.earlier')} onPress={() => p.onMoveEarlier(open)} /> : null}
          {open < total ? <Button kind="outlined" testID="upload-page-later" label={t('upload.later')} onPress={() => p.onMoveLater(open)} /> : null}
          <Button kind="outlined" danger testID="upload-page-delete" label={t('upload.deletePage')} onPress={() => p.onDelete(open)} />
        </Sheet>
      ) : null}
    </UploadFrame>
  );
}
const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: space[3] },
  tile: { padding: space[2], borderWidth: 2, borderRadius: radius.md },
});
