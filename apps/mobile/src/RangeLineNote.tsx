import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { hasRangeLine, type RangeLineRow } from '@fhr/core';
import { space, type, typeCalm } from '@fhr/ui';
import { useColors } from './kit.tsx';

/** What the bar is, once per page that has one (docs/clinical/range-bar.md, point 2). `rows` are the rows the page can draw. */
export function RangeLineNote({ rows, look, testID }: { rows: readonly (RangeLineRow | null)[]; look: 'standard' | 'calm'; testID: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const text = (look === 'calm' ? typeCalm : type).bodySmall;
  return rows.some(hasRangeLine) ? <Text testID={testID} style={{ color: c.onSurfaceVariant, fontSize: text.size, lineHeight: text.lineHeight, marginBottom: space[3] }}>{t('status.barNote')}</Text> : null;
}
