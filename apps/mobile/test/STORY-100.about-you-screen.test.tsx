// STORY-100 AC1, AC2, AC9, AC11 (screen), AC13, AC14, AC15 on Android: FS-1 "About you". Server render with the react-native test double.
// Contract: apps/mobile/src/AboutYouScreen.tsx, docs/testing/SLICE3_ACCEPTANCE.md section 6; copy: docs/design/mobile/family-setup.md FS-1.
// Same props as the web screen (see apps/web/test/STORY-100.about-you-screen.test.tsx). Differences: the date is ONE typed field, about-dob ("12 3 1954"),
// not three boxes; fields carry accessibilityLabel (the screen reader label); the refusal is announced as the screen title (a heading).
// Ids: about-you-title, about-name, about-dob, about-continue, about-reason, about-error, about-banner, about-handover-hint, about-under18-title, about-under18-ok.
// kit.tsx exports STANDARD_SCALE = { bodySize: 18, mainButtonMinHeight: 56, fieldMinHeight: 56 } and the screen's button and fields are built from kit's Button and fields.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, byId, idsOf, isDisabled, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { AboutYouScreen } = await import('../src/AboutYouScreen.tsx');
const { STANDARD_SCALE } = await import('../src/kit.tsx');

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const base = { initialName: 'Nina Newcomer', today: '2026-12-20', onContinue: noop, onOk: noop };
const filled = { day: '12', month: '3', year: '1980' };

describe('STORY-100 AC1 FS-1 shows the name, an empty date, and nothing else', () => {
  it('STORY-100 AC1 "Your name" is prefilled and editable; "Date of birth" is one empty typed field', () => {
    const html = render(<AboutYouScreen {...base} />);
    expect(byId(html, 'about-name')?.tag).toBe('input');
    expect(byId(html, 'about-name')?.attrs.value).toBe('Nina Newcomer');
    expect(byId(html, 'about-dob')?.tag).toBe('input');
    expect(byId(html, 'about-dob')?.attrs.value ?? '').toBe('');
    expect(pageText(html)).toContain('Your name');
    expect(pageText(html)).toContain('Date of birth');
  });
  it('STORY-100 AC1 an empty Google name leaves the name field empty', () => {
    expect(byId(render(<AboutYouScreen {...base} initialName="" />), 'about-name')?.attrs.value ?? '').toBe('');
  });
  it('STORY-100 AC1 no other field: two inputs and one button; no sex, relationship, or blood group wording', () => {
    const html = render(<AboutYouScreen {...base} />);
    expect(all(html, (e) => e.tag === 'input')).toHaveLength(2);
    expect(all(html, (e) => e.tag === 'button')).toHaveLength(1);
    expect(pageText(html)).not.toMatch(/\b(sex|gender|male|female|relationship|blood)\b/i);
  });
  it('STORY-100 the title is a heading', () => {
    const html = render(<AboutYouScreen {...base} />);
    expect(byId(html, 'about-you-title')?.attrs.role).toBe('heading');
    expect(text(byId(html, 'about-you-title'))).toBe('About you');
  });
});

describe('STORY-100 AC2 Continue waits for both fields, with the reason', () => {
  it('STORY-100 AC2 an empty date: disabled, "Add your date of birth"', () => {
    const html = render(<AboutYouScreen {...base} />);
    expect(isDisabled(byId(html, 'about-continue'))).toBe(true);
    expect(text(byId(html, 'about-reason'))).toBe('Add your date of birth');
    expect(text(byId(html, 'about-continue'))).toBe('Continue');
  });
  it('STORY-100 AC2 a cleared name with a date: "Name is needed"', () => {
    const html = render(<AboutYouScreen {...base} initialName="" initialDate={filled} />);
    expect(isDisabled(byId(html, 'about-continue'))).toBe(true);
    expect(text(byId(html, 'about-reason'))).toBe('Name is needed');
  });
  it('STORY-100 AC2 both filled: enabled, no reason', () => {
    const html = render(<AboutYouScreen {...base} initialDate={filled} />);
    expect(isDisabled(byId(html, 'about-continue'))).toBe(false);
    expect(byId(html, 'about-reason')).toBeNull();
    expect(byId(html, 'about-dob')?.attrs.value).toBe('12 3 1980');
  });
  it('STORY-100 edge offline: disabled with "Needs a connection"; saving: "Saving..." and disabled', () => {
    const off = render(<AboutYouScreen {...base} initialDate={filled} online={false} />);
    expect(isDisabled(byId(off, 'about-continue'))).toBe(true);
    expect(text(byId(off, 'about-reason'))).toBe('Needs a connection');
    const saving = render(<AboutYouScreen {...base} initialDate={filled} status="saving" />);
    expect(text(byId(saving, 'about-continue'))).toBe('Saving...');
    expect(isDisabled(byId(saving, 'about-continue'))).toBe(true);
  });
});

describe('STORY-100 AC3 typed-date errors use the same words as the web', () => {
  const msg = (d: Partial<typeof filled>) => text(byId(render(<AboutYouScreen {...base} initialDate={{ ...filled, ...d }} showErrors />), 'about-error'));
  it('STORY-100 AC3 day', () => expect(msg({ day: '32' })).toBe('Enter a day from 1 to 31'));
  it('STORY-100 AC3 month', () => expect(msg({ month: '13' })).toBe('Enter a month from 1 to 12'));
  it('STORY-100 AC3 year', () => expect(msg({ year: '80' })).toBe('Enter a year'));
  it('STORY-100 AC3 the future', () => expect(msg({ year: '2027' })).toBe('Date of birth cannot be in the future'));
  it('STORY-100 AC3 31 February is refused with some message', () => expect(msg({ day: '31', month: '2' }).length).toBeGreaterThan(0));
  it('STORY-100 AC3 a valid date shows no error, and errors stay hidden until the person has tried', () => {
    expect(byId(render(<AboutYouScreen {...base} initialDate={filled} showErrors />), 'about-error')).toBeNull();
    expect(byId(render(<AboutYouScreen {...base} initialDate={{ ...filled, day: '32' }} />), 'about-error')).toBeNull();
  });
});

describe('STORY-100 AC9 the under-18 refusal', () => {
  const html = render(<AboutYouScreen {...base} initialDate={{ day: '17', month: '5', year: '2012' }} status="under_18" />);
  it('STORY-100 AC9 the refusal is the screen title, with one button "OK"', () => {
    expect(text(byId(html, 'about-under18-title'))).toBe('You need to be 18 to have your own sign-in. Ask a parent to add you.');
    expect(byId(html, 'about-under18-title')?.attrs.role).toBe('heading');
    expect(text(byId(html, 'about-under18-ok'))).toBe('OK');
    expect(all(html, (e) => e.tag === 'button')).toHaveLength(1);
  });
  it('STORY-100 AC9 keeps nothing the person typed and says nothing about their age; there is no sign-out button', () => {
    expect(all(html, (e) => e.tag === 'input')).toHaveLength(0);
    for (const secret of ['Nina', 'Newcomer', '2012', 'aged', 'years old', '@']) expect(html, secret).not.toContain(secret);
    expect(pageText(html)).not.toMatch(/sign out/i);
  });
});

describe('STORY-100 AC11 handover', () => {
  it('STORY-100 AC11 the saved name and date are prefilled with the line "These are the details your family saved. Check them and fix anything that is wrong."', () => {
    const html = render(<AboutYouScreen {...base} initialName="Xavier Xtra" initialDate={{ day: '12', month: '3', year: '1950' }} handover />);
    expect(byId(html, 'about-name')?.attrs.value).toBe('Xavier Xtra');
    expect(byId(html, 'about-dob')?.attrs.value).toBe('12 3 1950');
    expect(text(byId(html, 'about-handover-hint'))).toBe('These are the details your family saved. Check them and fix anything that is wrong.');
    expect(byId(render(<AboutYouScreen {...base} />), 'about-handover-hint')).toBeNull();
  });
});

describe('STORY-100 AC13 Standard sizes', () => {
  it('STORY-100 AC13 the Standard scale is 18 sp text and 56 dp main buttons and fields (tokens.md section 6, OD-023)', () => {
    expect(STANDARD_SCALE).toEqual({ bodySize: 18, mainButtonMinHeight: 56, fieldMinHeight: 56 });
  });
});

describe('STORY-100 AC14 accessibility', () => {
  const html = render(<AboutYouScreen {...base} />);
  it('STORY-100 AC14 each field has a visible label and a screen-reader label', () => {
    expect(byId(html, 'about-name')?.attrs['aria-label']).toBe('Your name');
    expect(byId(html, 'about-dob')?.attrs['aria-label']).toBe('Date of birth');
    expect(pageText(html)).toContain('For example 12 3 1954');
  });
  it('STORY-100 AC14 reading order: title, name, date, reason, button', () => {
    expect(idsOf(html).filter((i) => i.startsWith('about-'))).toEqual(['about-you-title', 'about-name', 'about-dob', 'about-reason', 'about-continue']);
  });
});

describe('STORY-100 AC15 a failed save keeps what was typed', () => {
  const html = render(<AboutYouScreen {...base} initialDate={filled} status="failed" />);
  it('STORY-100 AC15 the banner says "We could not save. Try again.", the values stay, Continue is usable', () => {
    expect(text(byId(html, 'about-banner'))).toBe('We could not save. Try again.');
    expect(byId(html, 'about-banner')?.attrs.role).toBe('alert');
    expect(byId(html, 'about-name')?.attrs.value).toBe('Nina Newcomer');
    expect(byId(html, 'about-dob')?.attrs.value).toBe('12 3 1980');
    expect(isDisabled(byId(html, 'about-continue'))).toBe(false);
  });
});

describe('STORY-093 pseudo-locale', () => {
  it('STORY-100 every string comes from the catalogue: in en-XA nothing English is left', () => {
    const t = pageText(render(<AboutYouScreen {...base} initialDate={filled} status="failed" />, 'en-XA'));
    for (const s of ['Your name', 'Date of birth', 'Continue', 'We could not save']) expect(t, s).not.toContain(s);
    expect(t).toMatch(/[\u00C0-\u024F]/);
  });
});
