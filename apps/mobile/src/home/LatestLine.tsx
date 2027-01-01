import { useTranslation } from 'react-i18next';
import { homeGroups } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import { size } from '@fhr/ui';
import { useColors, useScale } from '../kit.tsx';
import { useSummary } from '../summary/SummaryProvider.tsx';
import { Text } from '../text.tsx';

/** "Latest report, 12 Dec 2026" under the name (STORY-132 AC6): the date of the newest result on Home; every older one says its own. */
export function LatestLine() {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const s = useSummary();
  const latest = s?.view.kind === 'content' ? homeGroups(s.view.summary).latest : null;
  if (!latest) return null;
  return <Text testID="home-latest" style={{ ...sc.body, color: c.ink2, minHeight: size.target, textAlignVertical: 'center', flexShrink: 1 }}>{t('look.latest', { date: formatDate(latest) })}</Text>;
}
