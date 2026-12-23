import { useRef } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button } from '../kit.tsx';

/** DF-3 "Pages" (S5-B10, contract sections 1 and 8): one button a stored page, so a report with no values can be looked at too. */
export function PageEntries(p: { pages: number; onPage: (pageNo: number, node: unknown) => void }) {
  const { t } = useTranslation();
  const nodes = useRef(new Map<number, unknown>());
  return (
    <View>
      {Array.from({ length: p.pages }, (_, i) => i + 1).map((n) => (
        <Button key={n} kind="outlined" testID={`report-page-link-${n}`} label={t('reports.page.title', { n, total: p.pages })} focusRef={(node) => { nodes.current.set(n, node); }} onPress={() => p.onPage(n, nodes.current.get(n))} />
      ))}
    </View>
  );
}
