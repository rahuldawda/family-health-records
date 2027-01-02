import i18next from 'i18next';
import common from '../locales/en/common.json' with { type: 'json' };
import home from '../locales/en/home.json' with { type: 'json' };
import signin from '../locales/en/signin.json' with { type: 'json' };
import consent from '../locales/en/consent.json' with { type: 'json' };
import lock from '../locales/en/lock.json' with { type: 'json' };
import policy from '../locales/en/policy.json' with { type: 'json' };
import family from '../locales/en/family.json' with { type: 'json' };
import calm from '../locales/en/calm.json' with { type: 'json' };
import upload from '../locales/en/upload.json' with { type: 'json' };
import review from '../locales/en/review.json' with { type: 'json' };
import trends from '../locales/en/trends.json' with { type: 'json' };
import summary from '../locales/en/summary.json' with { type: 'json' };
import reports from '../locales/en/reports.json' with { type: 'json' };
import doctor from '../locales/en/doctor.json' with { type: 'json' };
import emergency from '../locales/en/emergency.json' with { type: 'json' };
import disclaimer from '../locales/en/disclaimer.json' with { type: 'json' };
import trash from '../locales/en/trash.json' with { type: 'json' };
import exportCatalogue from '../locales/en/export.json' with { type: 'json' };
import deleteCatalogue from '../locales/en/delete.json' with { type: 'json' };
import status from '../locales/en/status.json' with { type: 'json' };
import person from '../locales/en/person.json' with { type: 'json' };
import update from '../locales/en/update.json' with { type: 'json' };
import changes from '../locales/en/changes.json' with { type: 'json' };
import checkall from '../locales/en/checkall.json' with { type: 'json' };
import appearance from '../locales/en/appearance.json' with { type: 'json' };
import look from '../locales/en/look.json' with { type: 'json' };
import { pseudoLocalize } from './pseudo.ts';

export { pseudoLocalize };

export const PSEUDO_LOCALE = 'en-XA';
export const bundledResources = { en: { translation: { ...common, ...home, ...signin, ...consent, ...lock, ...policy, ...family, ...upload, ...review, ...checkall, ...trends, ...summary, ...reports, ...doctor, ...emergency, ...disclaimer, ...trash, ...person, ...exportCatalogue, ...deleteCatalogue, ...calm, ...status, ...update, ...changes, ...appearance, ...look } } };

export interface I18nOptions {
  locale: string;
  isDev?: boolean;
  /** Replaces the bundled catalogue. Shape: { en: {...nested...}, hi: {...} } (the "translation" namespace). */
  resources?: Record<string, object>;
}

export interface I18n {
  locale: string;
  /** The underlying i18next instance, for react-i18next's I18nextProvider. */
  instance: typeof i18next;
  t(key: string, opts?: Record<string, unknown>): string;
  formatDate(d: Date | string): string;
  formatNumber(n: number, o?: Intl.NumberFormatOptions): string;
}

const FORMAT_LOCALE = 'en-IN';
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

function resolveLanguage(locale: string): string {
  const base = locale.split('-')[0]?.toLowerCase() ?? 'en';
  return base === 'hi' ? 'hi' : 'en';
}

/** Dates as "19 Dec 2026" (date-only strings are not shifted by the time zone). */
export function formatDate(d: Date | string): string {
  const m = typeof d === 'string' ? DATE_ONLY.exec(d) : null;
  const date = m ? new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!)) : typeof d === 'string' ? new Date(d) : d;
  return new Intl.DateTimeFormat(FORMAT_LOCALE, {
    day: 'numeric', month: 'short', year: 'numeric', ...(m ? { timeZone: 'UTC' } : {}),
  }).format(date);
}

/** A moment as "27 Dec 2026, 3:30 pm" (the day a request can still be cancelled closes at this time). */
export function formatDateTime(d: Date | string): string {
  return new Intl.DateTimeFormat(FORMAT_LOCALE, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(typeof d === 'string' ? new Date(d) : d);
}

function pseudoResources<T>(node: T): T {
  if (typeof node === 'string') return pseudoLocalize(node) as unknown as T;
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, pseudoResources(v)])) as T;
  return node;
}

export function createI18n(o: I18nOptions): I18n {
  const isDev = o.isDev ?? false;
  const pseudo = o.locale.toLowerCase() === PSEUDO_LOCALE.toLowerCase();
  const lng = pseudo ? 'en' : resolveLanguage(o.locale);
  const resources = o.resources
    ? Object.fromEntries(Object.entries(o.resources).map(([l, tr]) => [l, { translation: tr }]))
    : bundledResources;
  // en-XA transforms the message TEMPLATES before i18next fills in {{values}}, so names, dates and counts stay as they are (they are data).
  const shown = pseudo ? pseudoResources(resources) : resources;
  const instance = i18next.createInstance();
  void instance.init({
    lng,
    // In development a key missing in the locale shows its name even if English has it.
    fallbackLng: isDev ? false : 'en',
    resources: shown,
    initAsync: false,
    interpolation: { escapeValue: false },
    returnEmptyString: false,
    parseMissingKeyHandler: (key: string) => key,
  });
  return {
    locale: o.locale,
    instance,
    t: (key, opts) => {
      const out = instance.t(key, opts ?? {}) as unknown as string;
      return out && out.length > 0 ? out : key;
    },
    formatDate,
    formatNumber: (n, opts) => new Intl.NumberFormat(FORMAT_LOCALE, opts).format(n),
  };
}
