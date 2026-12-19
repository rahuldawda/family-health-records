import { StrictMode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '@fhr/i18n';
import { HomeScreen } from './HomeScreen.tsx';
import { applyTokens } from './tokens-css.ts';
import './styles.css';

const dark = window.matchMedia('(prefers-color-scheme: dark)');
const apply = () => applyTokens(document.documentElement, dark.matches ? 'dark' : 'light');
apply();
dark.addEventListener('change', apply);

const i18n = createI18n({ locale: navigator.language, isDev: import.meta.env.DEV });
// WCAG 3.1.1: the page language follows the language actually shown.
document.documentElement.lang = i18n.locale;

// Render synchronously so the screen is in the DOM before the load event (no empty first paint).
flushSync(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <I18nextProvider i18n={i18n.instance}>
        <HomeScreen />
      </I18nextProvider>
    </StrictMode>,
  );
});
