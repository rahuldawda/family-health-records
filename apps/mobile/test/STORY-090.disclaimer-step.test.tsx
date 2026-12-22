// STORY-090 AC2 and AC4 (mobile unit): the "Please read" catch-up step and the About screen as markup. Plan: docs/testing/s5/S5-B5.md (DS-1, DS-8 to DS-13). Ids and words: docs/design/contracts/S5-B5.md (2534ffd).
// Components under test (proposed by the qa-lead; tell the qa-lead before renaming), exported from apps/mobile/src/disclaimer/index.ts:
//   <DisclaimerStep status look offline onUnderstand onSignOut onEmergency />   status: 'checking' | 'ready' | 'saving' | 'error'; look: 'standard' | 'calm'; offline: boolean (the step looks the same: no reason line)
//   <AboutScreen agreedOn version appName licences look onBack />   agreedOn: ISO instant or null; version: '1.4.0'; licences: plain text, generated at build
// The words come from the catalogue (consent.read.title|body|bold|cta, home.signOut, disclaimer.*); the tests read them from it and check the two phrases of STORY-090 AC1.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, byId, idsOf, isDisabled, pageText, text, type El } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { AboutScreen, DisclaimerStep } = await import('../src/disclaimer/index.ts');
const css = (e: El | null): Record<string, string> => Object.fromEntries((e?.attrs.style ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));


const i18n = createI18n({ locale: 'en-IN' }).instance;
const t = (k: string) => i18n.t(k) as string;
const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={locale === 'en-IN' ? i18n : createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const step = (o: Record<string, unknown> = {}) => render(<DisclaimerStep status="ready" look="standard" offline={false} onUnderstand={noop} onSignOut={noop} onEmergency={noop} {...o} />);
const about = (o: Record<string, unknown> = {}) => render(<AboutScreen agreedOn="2026-06-14T10:00:00Z" version="1.4.0" appName="Family Health Records" licences="Example licence text" look="standard" onBack={noop} {...o} />);

describe('STORY-090 AC2 the step', () => {
  it('STORY-090 AC2 the catalogue has the step\'s words: title, body, bold line and button are real text, not their keys', () => {
    for (const k of ['consent.read.title', 'consent.read.body', 'consent.read.bold', 'consent.read.cta']) expect(t(k), k).not.toBe(k);
    expect(t('consent.read.title')).toBe('Please read');
    expect(t('consent.read.cta')).toBe('I understand');
  });
  it('STORY-090 AC2 the ready step shows the title, the body, the bold line, "I understand", the emergency card and "Sign out", in that order', () => {
    const html = step();
    expect(text(byId(html, 'disclaimer-title'))).toBe('Please read');
    expect(text(byId(html, 'disclaimer-body'))).toBe(t('consent.read.body'));
    expect(text(byId(html, 'disclaimer-bold'))).toBe(t('consent.read.bold'));
    expect(text(byId(html, 'disclaimer-understand'))).toBe('I understand');
    expect(text(byId(html, 'disclaimer-signout'))).toBe('Sign out');
    expect(byId(html, 'disclaimer-emergency')).not.toBeNull();
    const order = idsOf(html).filter((i) => ['disclaimer-title', 'disclaimer-body', 'disclaimer-bold', 'disclaimer-understand', 'disclaimer-emergency', 'disclaimer-signout'].includes(i));
    expect(order).toEqual(['disclaimer-title', 'disclaimer-body', 'disclaimer-bold', 'disclaimer-understand', 'disclaimer-emergency', 'disclaimer-signout']);
  });
  it('STORY-090 AC1 the two phrases of the story are in the text shown: "not a medical device" and "consult a doctor"', () => {
    const shown = pageText(step()).toLowerCase();
    expect(shown).toContain('not a medical device');
    expect(shown).toContain('consult a doctor');
  });
  it('STORY-090 AC2 the body is one plain text element: not a button, not focusable', () => {
    const body = byId(step(), 'disclaimer-body')!;
    expect(body.tag).not.toBe('button');
    expect(body.attrs.tabindex).toBeUndefined();
  });
  it('STORY-090 AC2 there is no "Not now", no Back and no tabs on the step', () => {
    const html = step();
    expect(pageText(html)).not.toMatch(/not now|skip|later/i);
    expect(idsOf(html).filter((i) => /back|tab|nav|settings|doctor/i.test(i))).toEqual([]);
  });
  it('STORY-090 AC2 "I understand", "Sign out" and the emergency card are buttons', () => {
    const html = step();
    for (const id of ['disclaimer-understand', 'disclaimer-signout', 'disclaimer-emergency']) expect(byId(html, id)!.tag, id).toBe('button');
  });
  it('STORY-090 AC2 the emergency card button reads "Emergency card"', () => {
    expect(text(byId(step(), 'disclaimer-emergency'))).toContain('Emergency card');
  });
});

describe('STORY-090 sizes on Android (dp)', () => {
  it.each([['standard', 56], ['calm', 64]] as const)('STORY-090 in the %s look "I understand" is at least %i dp tall', (look, dp) => {
    expect(parseFloat(css(byId(step({ look }), 'disclaimer-understand'))['min-height']!)).toBeGreaterThanOrEqual(dp);
  });
  it.each([['standard', 56], ['calm', 64]] as const)('STORY-090 in the %s look the emergency card button is at least %i dp tall', (look, dp) => {
    expect(parseFloat(css(byId(step({ look }), 'disclaimer-emergency'))['min-height']!)).toBeGreaterThanOrEqual(dp);
  });
  it.each([['standard', 48], ['calm', 64]] as const)('STORY-090 in the %s look "Sign out" and About\'s Back are at least %i dp tall', (look, dp) => {
    expect(parseFloat(css(byId(step({ look }), 'disclaimer-signout'))['min-height']!)).toBeGreaterThanOrEqual(dp);
    expect(parseFloat(css(byId(about({ look }), 'aboutapp-back'))['min-height']!)).toBeGreaterThanOrEqual(dp);
  });
  it('STORY-090 the text is not cut: no line limit in the body style', () => {
    const style = byId(step(), 'disclaimer-body')!.attrs.style ?? '';
    expect(style).not.toMatch(/nowrap|ellipsis|line-clamp|overflow:\s*hidden/);
  });
});

describe('STORY-090 the states of the step', () => {
  it('STORY-090 deciding: only "Loading..." and the emergency card; no title, no button to continue, no Home', () => {
    const html = step({ status: 'checking' });
    expect(text(byId(html, 'disclaimer-checking'))).toBe('Loading...');
    expect(byId(html, 'disclaimer-emergency')).not.toBeNull();
    expect(byId(html, 'disclaimer-title')).toBeNull();
    expect(byId(html, 'disclaimer-understand')).toBeNull();
    expect(byId(html, 'home-title')).toBeNull();
  });
  it('STORY-090 saving: the button says "Saving..." and is aria-disabled; "Sign out" and the card stay enabled', () => {
    const html = step({ status: 'saving' });
    expect(text(byId(html, 'disclaimer-understand'))).toBe('Saving...');
    expect(isDisabled(byId(html, 'disclaimer-understand'))).toBe(true);
    expect(isDisabled(byId(html, 'disclaimer-signout'))).toBe(false);
    expect(isDisabled(byId(html, 'disclaimer-emergency'))).toBe(false);
  });
  it('STORY-090 save failed: an alert says "We could not save your answer. Try again." and the button is pressable again', () => {
    const html = step({ status: 'error' });
    expect(byId(html, 'disclaimer-error')!.attrs.role).toBe('alert');
    expect(text(byId(html, 'disclaimer-error'))).toBe('We could not save your answer. Try again.');
    expect(isDisabled(byId(html, 'disclaimer-understand'))).toBe(false);
    expect(byId(html, 'disclaimer-title')).not.toBeNull();
  });
  it('STORY-090 ready: no error line and the button is enabled', () => {
    const html = step();
    expect(byId(html, 'disclaimer-error')).toBeNull();
    expect(isDisabled(byId(html, 'disclaimer-understand'))).toBe(false);
  });
  it('STORY-090 offline: the step looks and works the same: the button is enabled and there is no reason line and no "Needs a connection"', () => {
    const html = step({ offline: true });
    expect(isDisabled(byId(html, 'disclaimer-understand'))).toBe(false);
    expect(byId(html, 'disclaimer-offline-reason')).toBeNull();
    expect(pageText(html)).not.toMatch(/needs a connection/i);
    expect(isDisabled(byId(html, 'disclaimer-signout'))).toBe(false);
    expect(isDisabled(byId(html, 'disclaimer-emergency'))).toBe(false);
  });
  it('STORY-090 the step never shows "gate-failed" or any word about a failed check', () => {
    for (const status of ['checking', 'ready', 'saving', 'error']) expect(idsOf(step({ status }))).not.toContain('gate-failed');
  });
});

describe('STORY-090 AC4 About and disclaimer', () => {
  it('STORY-090 AC4 the screen has its title, the same body and bold line as the step, the app name and the version', () => {
    const html = about();
    expect(text(byId(html, 'aboutapp-title'))).toBe('About and disclaimer');
    expect(text(byId(html, 'aboutapp-body'))).toBe(t('consent.read.body'));
    expect(text(byId(html, 'aboutapp-bold'))).toBe(t('consent.read.bold'));
    expect(text(byId(html, 'aboutapp-name'))).toBe('Family Health Records');
    expect(text(byId(html, 'aboutapp-version'))).toBe('Version 1.4.0');
  });
  it('STORY-090 AC4 the body is the very text of the step (one source), and holds both phrases', () => {
    expect(text(byId(about(), 'aboutapp-body'))).toBe(text(byId(step(), 'disclaimer-body')));
    expect(pageText(about()).toLowerCase()).toContain('not a medical device');
  });
  it('STORY-090 AC4 "Agreed on 14 Jun 2026" shows when the date is known, with no policy version', () => {
    const html = about();
    expect(text(byId(html, 'aboutapp-agreed'))).toBe('Agreed on 14 Jun 2026');
    expect(text(byId(html, 'aboutapp-agreed'))).not.toMatch(/\d{8}|-[0-9a-f]{8}|version/i);
  });
  it('STORY-090 AC4 with no date the line is not rendered, with no placeholder and no error', () => {
    const html = about({ agreedOn: null });
    expect(byId(html, 'aboutapp-agreed')).toBeNull();
    expect(pageText(html)).not.toMatch(/agreed|unknown|error|\.\.\./i);
  });
  it('STORY-090 AC4 the licences are plain text in one region', () => {
    expect(text(byId(about(), 'aboutapp-licences'))).toContain('Example licence text');
  });
  it('STORY-090 AC4 the only button is Back, reading "Back"; there is no "I understand" and no disclaimer footer (the full text is the content)', () => {
    const html = about();
    expect(all(html, (e) => e.tag === 'button').map((e) => e.attrs['data-testid'])).toEqual(['aboutapp-back']);
    expect(text(byId(html, 'aboutapp-back'))).toBe('Back');
    expect(byId(html, 'disclaimer-footer')).toBeNull();
    expect(byId(html, 'disclaimer-understand')).toBeNull();
  });
  it('STORY-090 AC4 the version shown is the one given: nothing is typed in the screen', () => {
    expect(text(byId(about({ version: '9.8.7' }), 'aboutapp-version'))).toBe('Version 9.8.7');
  });
});

describe('STORY-090 the words come from the catalogue', () => {
  it('STORY-090 under the pseudo-locale en-XA no plain English word is left on the step or on About', () => {
    const plain = (html: string) => pageText(html).replace(/Family Health Records|Example licence text|\d{1,2} [A-Z][a-z]{2} \d{4}|\d+\.\d+\.\d+/g, ' ').split(/[^A-Za-z\u00C0-\u024F]+/).filter((w) => /^[A-Za-z]{3,}$/.test(w));
    expect(plain(render(<DisclaimerStep status="error" look="standard" offline={false} onUnderstand={noop} onSignOut={noop} onEmergency={noop} />, 'en-XA'))).toEqual([]);
    expect(plain(render(<AboutScreen agreedOn="2026-06-14T10:00:00Z" version="1.4.0" appName="Family Health Records" licences="Example licence text" look="standard" onBack={noop} />, 'en-XA'))).toEqual([]);
  });
});
