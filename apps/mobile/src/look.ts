// STORY-132: small rules of the look that more than one screen needs.
import { useWindowDimensions } from 'react-native';
import { rangeParts, type RangeParts } from '@fhr/core';
import { layout, space } from '@fhr/ui';
import type { useTranslation } from 'react-i18next';
import { useInCalm } from './regular-sizes.tsx';

/** Is this drawn in the new look? A person in Calm keeps the shapes they had. Outside a screen being drawn (a test calls a component as a plain function) there is no context: then it is. */
export function useLook(): boolean {
  try { return !useInCalm(); } catch { return true; }
}

/** The room at the sides of a screen: 24 in the look, 16 on a narrow phone and for a person in Calm. */
export function useSide(): number {
  const look = useLook();
  const { width } = useWindowDimensions();
  return look && width >= 390 ? layout.phoneSide : space[4];
}

/** From about one and a half times the normal text the parts of a row stand under each other (components.md section 9). */
export function useStacked(): boolean {
  const { width, fontScale } = useWindowDimensions();
  return fontScale >= 1.45 || width / fontScale < 270;
}

/** A range in words, "12 to 15", "under 200", "up to 200", "over 40", with Indian grouping; what the report printed where it is no range the app can place; null without one. */
export function rangeWords(t: ReturnType<typeof useTranslation>['t'], r: Parameters<typeof rangeParts>[0]): string | null {
  return partsWords(t, rangeParts(r));
}
export function partsWords(t: ReturnType<typeof useTranslation>['t'], parts: RangeParts): string | null {
  if (!parts) return null;
  if (parts.kind === 'words') return parts.text;
  if (parts.kind === 'between') return t('look.range.between', { low: parts.low, high: parts.high });
  if ('low' in parts) return parts.kind === 'orOver' ? t('look.range.orOver', { low: parts.low }) : t('look.range.over', { low: parts.low });
  return parts.kind === 'upTo' ? t('look.range.upTo', { high: parts.high }) : t('look.range.under', { high: parts.high });
}
