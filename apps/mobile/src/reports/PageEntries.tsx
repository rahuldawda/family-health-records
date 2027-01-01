import { useRef } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { Button, useColors, useScale } from '../kit.tsx';
import { Text } from '../text.tsx';

/** DF-3 "Pages" (S5-B10, contract sections 1 and 8): one button a stored page, so a report with no values can be looked at too. */
export function PageEntries(p: { pages: number; onPage: (pageNo: number, node: unknown) => void }) {
  const { t } = useTranslation();
  const nodes = useRef(new Map<number, unknown>());
  const c = useColors();
  const sc = useScale();
  // the look: sheets of paper with their number; the page itself is read only when it is opened
  if (sc.look) return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3], marginVertical: space[4] }}>
      {Array.from({ length: p.pages }, (_, i) => i + 1).map((n) => (
        <Pressable
          key={n} ref={(node) => { nodes.current.set(n, node); }} testID={`report-page-link-${n}`} accessibilityRole="button" accessibilityLabel={t('reports.page.title', { n, total: p.pages })} onPress={() => p.onPage(n, nodes.current.get(n))}
          style={{ minWidth: 60, minHeight: 84, padding: space[2], alignItems: 'center', justifyContent: 'center', borderRadius: 4, borderWidth: 1, borderColor: c.edge, backgroundColor: c.surfaceContainer }}
        >
          <Text style={{ ...sc.body, color: c.ink2 }}>{String(n)}</Text>
        </Pressable>
      ))}
    </View>
  );
  return (
    <View>
      {Array.from({ length: p.pages }, (_, i) => i + 1).map((n) => (
        <Button key={n} kind="outlined" testID={`report-page-link-${n}`} label={t('reports.page.title', { n, total: p.pages })} focusRef={(node) => { nodes.current.set(n, node); }} onPress={() => p.onPage(n, nodes.current.get(n))} />
      ))}
    </View>
  );
}
