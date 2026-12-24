import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '@fhr/i18n';

export const render = (el: ReactElement): string => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
/** A module the build has not made yet, loaded inside a test so that only the tests that need it fail. */
export const load = async <T,>(path: string): Promise<T> => (await import(/* @vite-ignore */ path)) as T;
