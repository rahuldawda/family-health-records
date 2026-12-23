// Layout C (STORY-102 to STORY-107): rendering with the slice 4 react-native double and reading styles.
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '@fhr/i18n';
import type { El } from './html.ts';

export const render = (el: ReactElement): string => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
/** The inline style of an element, as the double writes it: { 'min-height': '56px', ... }. */
export const css = (e: El | null): Record<string, string> => Object.fromEntries((e?.attrs['style'] ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
export const num = (v: string | undefined): number => parseFloat(v ?? 'NaN');
/** A module the build has not made yet, loaded inside a test so that only the tests that need it fail. */
export const load = async <T,>(path: string): Promise<T> => (await import(/* @vite-ignore */ path)) as T;
