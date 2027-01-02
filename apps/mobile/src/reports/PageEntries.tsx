import { useRef } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space } from '@fhr/ui';
import { Icon } from '../Icon.tsx';
import { Button, useScale } from '../kit.tsx';

/** DF-3 "Pages" (S5-B10, contract sections 1 and 8): one button a stored page, so a report with no values can be looked at too. */
export function PageEntries(p: { pages: number; onPage: (pageNo: number, node: unknown) => void }) {
  const { t } = useTranslation();
  const nodes = useRef(new Map<number, unknown>());
  const sc = useScale();
  // the look: the sign of a file and its words; an empty sheet with a number tells nobody that it is a page (the page itself is read only when it is opened)
  if (sc.look) return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2], marginVertical: space[4] }}>
      {Array.from({ length: p.pages }, (_, i) => i + 1).map((n) => (
        <Button key={n} kind="outlined" tight testID={`report-page-link-${n}`} mark={<Icon name="reports" />} label={t('reports.page.title', { n, total: p.pages })} focusRef={(node) => { nodes.current.set(n, node); }} onPress={() => p.onPage(n, nodes.current.get(n))} />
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
