import { todayInIndia } from '@fhr/core';
import { formatDate } from '@fhr/i18n';
import type { useTranslation } from 'react-i18next';

/** A server timestamp as a day for people ("27 Dec 2026"), the day it is in India. An unreadable value gives ''. */
export function indiaDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatDate(todayInIndia(d));
}

/** The undo deadline as "27 Dec 2026, 3:30 pm" in India time (UTC+5:30, no daylight saving), whatever the device zone. The date is formatted separately; the pattern and the am/pm words come from the catalogue (common.dateTime, common.timeAm, common.timePm). An unreadable value gives ''. */
export function indiaDateTime(iso: string, t: ReturnType<typeof useTranslation>['t']): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const local = new Date(d.getTime() + 330 * 60_000);
  const h = local.getUTCHours();
  const parts = { h: h % 12 === 0 ? 12 : h % 12, mm: String(local.getUTCMinutes()).padStart(2, '0') };
  return t('common.dateTime', { date: indiaDate(iso), time: h < 12 ? t('common.timeAm', parts) : t('common.timePm', parts) });
}
