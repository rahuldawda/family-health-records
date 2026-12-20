import { todayInIndia } from '@fhr/core';
import { formatDate } from '@fhr/i18n';

/** A server timestamp as a day for people ("27 Dec 2026"), the day it is in India. An unreadable value gives ''. */
export function indiaDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : formatDate(todayInIndia(d));
}
