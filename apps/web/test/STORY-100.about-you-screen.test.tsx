// STORY-100 AC1, AC2, AC9, AC11 (screen), AC13, AC14, AC15 on the web: FS-1 "About you". Server render, like STORY-085.signin-screen.
// Contract: apps/web/src/AboutYouScreen.tsx, docs/testing/SLICE3_ACCEPTANCE.md section 6; copy: docs/design/web/family-setup.md FS-1.
// Props: { initialName, initialDate?: {day, month, year}, handover?, online? (default true), status?: 'idle'|'saving'|'failed'|'under_18', showErrors?,
//          today ('YYYY-MM-DD', India), onContinue({full_name, date_of_birth}), onOk() }
// Test ids: about-you-title (the h1), about-name, about-day, about-month, about-year, about-continue, about-reason, about-error, about-banner,
//           about-handover-hint, about-under18-title, about-under18-ok.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { AboutYouScreen } from '../src/AboutYouScreen.tsx';
import { all, byId, idsOf, isDisabled, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const base = { initialName: 'Nina Newcomer', today: '2026-12-20', onContinue: noop, onOk: noop };
const filled = { day: '12', month: '3', year: '1980' };

describe('STORY-100 AC1 FS-1 shows the name, an empty date, and nothing else', () => {
  it('STORY-100 AC1 "Your name" is prefilled with the display name and editable; "Date of birth" is empty', () => {
    const html = render(<AboutYouScreen {...base} />);
    const name = byId(html, 'about-name');
    expect(name?.tag).toBe('input');
    expect(name?.attrs.value).toBe('Nina Newcomer');
    expect(name?.attrs.autocomplete).toBe('name');
    expect(name?.attrs.readonly).toBeUndefined();
    for (const id of ['about-day', 'about-month', 'about-year']) expect(byId(html, id)?.attrs.value ?? '').toBe('');
    expect(pageText(html)).toContain('Your name');
    expect(pageText(html)).toContain('Date of birth');
  });

  it('STORY-100 AC1 an empty Google name leaves the name field empty', () => {
    const html = render(<AboutYouScreen {...base} initialName="" />);
    expect(byId(html, 'about-name')?.attrs.value ?? '').toBe('');
  });

  it('STORY-100 AC1 no other field: four inputs and one button, no sex, relationship, select, textarea or checkbox', () => {
    const html = render(<AboutYouScreen {...base} />);
    expect(all(html, (e) => e.tag === 'input')).toHaveLength(4);
    expect(all(html, (e) => ['select', 'textarea'].includes(e.tag))).toHaveLength(0);
    expect(all(html, (e) => e.tag === 'input' && ['checkbox', 'radio', 'date'].includes(e.attrs.type ?? ''))).toHaveLength(0);
    expect(all(html, (e) => e.tag === 'button')).toHaveLength(1);
    expect(pageText(html)).not.toMatch(/\b(sex|gender|male|female|relationship|blood)\b/i);
  });

  it('STORY-100 one h1 and one main landmark; the h1 is the screen title', () => {
    const html = render(<AboutYouScreen {...base} />);
    expect(all(html, (e) => e.tag === 'h1')).toHaveLength(1);
    expect(all(html, (e) => e.tag === 'main')).toHaveLength(1);
    expect(byId(html, 'about-you-title')?.tag).toBe('h1');
    expect(text(byId(html, 'about-you-title'))).toBe('About you');
  });
});

describe('STORY-100 AC2 Continue waits for both fields, with the reason', () => {
  it('STORY-100 AC2 an empty date: Continue is aria-disabled and the reason says "Add your date of birth"', () => {
    const html = render(<AboutYouScreen {...base} />);
    expect(isDisabled(byId(html, 'about-continue'))).toBe(true);
    expect(text(byId(html, 'about-reason'))).toBe('Add your date of birth');
    expect(text(byId(html, 'about-continue'))).toBe('Continue');
    expect(byId(html, 'about-continue')?.attrs['aria-describedby']).toBe(byId(html, 'about-reason')?.attrs.id);
  });

  it('STORY-100 AC2 a cleared name with a date: the reason says "Name is needed"', () => {
    const html = render(<AboutYouScreen {...base} initialName="" initialDate={filled} />);
    expect(isDisabled(byId(html, 'about-continue'))).toBe(true);
    expect(text(byId(html, 'about-reason'))).toBe('Name is needed');
  });

  it('STORY-100 AC2 both filled: Continue is enabled and there is no reason line', () => {
    const html = render(<AboutYouScreen {...base} initialDate={filled} />);
    expect(isDisabled(byId(html, 'about-continue'))).toBe(false);
    expect(byId(html, 'about-reason')).toBeNull();
  });

  it('STORY-100 edge offline: Continue is disabled with the reason "Needs a connection"', () => {
    const html = render(<AboutYouScreen {...base} initialDate={filled} online={false} />);
    expect(isDisabled(byId(html, 'about-continue'))).toBe(true);
    expect(text(byId(html, 'about-reason'))).toBe('Needs a connection');
  });

  it('STORY-100 edge saving: the button says "Saving..." and is not usable', () => {
    const html = render(<AboutYouScreen {...base} initialDate={filled} status="saving" />);
    expect(text(byId(html, 'about-continue'))).toBe('Saving...');
    expect(isDisabled(byId(html, 'about-continue'))).toBe(true);
  });
});

describe('STORY-100 AC3 typed-date errors are shown with the design text and name the field', () => {
  const err = (d: Partial<typeof filled>) => {
    const html = render(<AboutYouScreen {...base} initialDate={{ ...filled, ...d }} showErrors />);
    return { html, message: text(byId(html, 'about-error')) };
  };
  it('STORY-100 AC3 day', () => expect(err({ day: '32' }).message).toBe('Enter a day from 1 to 31'));
  it('STORY-100 AC3 month', () => expect(err({ month: '13' }).message).toBe('Enter a month from 1 to 12'));
  it('STORY-100 AC3 year', () => expect(err({ year: '80' }).message).toBe('Enter a year'));
  it('STORY-100 AC3 the future', () => expect(err({ year: '2027' }).message).toBe('Date of birth cannot be in the future'));
  it('STORY-100 AC3 31 February is refused with some message (the designer\'s words), not accepted', () => {
    const r = err({ day: '31', month: '2' });
    expect(r.message.length).toBeGreaterThan(0);
    expect(r.message).not.toContain('error.');
  });
  it('STORY-100 AC3 the invalid box is marked, the others are not, and the error is in a live region', () => {
    const { html } = err({ month: '13' });
    expect(byId(html, 'about-month')?.attrs['aria-invalid']).toBe('true');
    expect(byId(html, 'about-day')?.attrs['aria-invalid']).not.toBe('true');
    expect(['alert', 'status']).toContain(byId(html, 'about-error')?.attrs.role);
  });
  it('STORY-100 AC3 a valid date shows no error even when errors are switched on', () => {
    expect(byId(err({}).html, 'about-error')).toBeNull();
  });
  it('STORY-100 AC3 errors stay hidden until the person has tried (showErrors off)', () => {
    expect(byId(render(<AboutYouScreen {...base} initialDate={{ ...filled, day: '32' }} />), 'about-error')).toBeNull();
  });
});

describe('STORY-100 AC9 the under-18 refusal', () => {
  const html = render(<AboutYouScreen {...base} initialDate={{ day: '17', month: '5', year: '2012' }} status="under_18" />);
  it('STORY-100 AC9 shows exactly "You need to be 18 to have your own sign-in. Ask a parent to add you." as the heading in an alert, and one button "OK"', () => {
    expect(text(byId(html, 'about-under18-title'))).toBe('You need to be 18 to have your own sign-in. Ask a parent to add you.');
    expect(byId(html, 'about-under18-title')?.tag).toBe('h1');
    expect(all(html, (e) => e.attrs.role === 'alert').length).toBeGreaterThanOrEqual(1);
    expect(text(byId(html, 'about-under18-ok'))).toBe('OK');
    expect(all(html, (e) => e.tag === 'button')).toHaveLength(1);
  });
  it('STORY-100 AC9 keeps nothing the person typed: no form, no name, no date, no age, no email on the page', () => {
    expect(all(html, (e) => e.tag === 'input')).toHaveLength(0);
    for (const secret of ['Nina', 'Newcomer', '2012', 'aged', 'years old', '@']) expect(html, secret).not.toContain(secret);
  });
  it('STORY-100 AC9 offers no sign-out button (there is nothing left to sign out of)', () => {
    expect(pageText(html)).not.toMatch(/sign out/i);
  });
});

describe('STORY-100 AC11 handover: the saved name and date are shown to confirm', () => {
  const html = render(<AboutYouScreen {...base} initialName="Xavier Xtra" initialDate={{ day: '12', month: '3', year: '1950' }} handover />);
  it('STORY-100 AC11 prefilled values and the line "These are the details your family saved. Check them and fix anything that is wrong."', () => {
    expect(byId(html, 'about-name')?.attrs.value).toBe('Xavier Xtra');
    expect([byId(html, 'about-day'), byId(html, 'about-month'), byId(html, 'about-year')].map((e) => e?.attrs.value)).toEqual(['12', '3', '1950']);
    expect(text(byId(html, 'about-handover-hint'))).toBe('These are the details your family saved. Check them and fix anything that is wrong.');
  });
  it('STORY-100 AC11 without a handover there is no such line', () => {
    expect(byId(render(<AboutYouScreen {...base} />), 'about-handover-hint')).toBeNull();
  });
});

describe('STORY-100 AC13 Standard sizes', () => {
  const css = readFileSync(resolve(import.meta.dirname, '../src/styles.css'), 'utf8');
  it('STORY-100 AC13 the main button and the fields use the 56 px classes of the Standard scale, never a Calm class', () => {
    const html = render(<AboutYouScreen {...base} initialDate={filled} />);
    expect(byId(html, 'about-continue')?.attrs.class).toMatch(/\bbtn\b/);
    expect(byId(html, 'about-continue')?.attrs.class).toMatch(/\bbtn-primary\b/);
    for (const id of ['about-name', 'about-day', 'about-month', 'about-year']) expect(byId(html, id)?.attrs.class, id).toMatch(/\bfield\b/);
    expect(html).not.toMatch(/calm/i);
    expect(css).toMatch(/\.btn\s*\{[^}]*min-height:\s*56px/s);
    expect(css).toMatch(/\.field\s*\{[^}]*min-height:\s*56px/s);
  });
});

describe('STORY-100 AC14 accessibility of the markup', () => {
  const html = render(<AboutYouScreen {...base} />);
  it('STORY-100 AC14 each field has a visible label above it, tied with for/id', () => {
    for (const [id, label] of [['about-name', 'Your name'], ['about-day', 'Day'], ['about-month', 'Month'], ['about-year', 'Year']] as const) {
      const field = byId(html, id);
      const lab = all(html, (e) => e.tag === 'label' && e.attrs.for === field?.attrs.id)[0];
      expect(field?.attrs.id, id).toBeTruthy();
      expect(text(lab ?? null), id).toBe(label);
    }
  });
  it('STORY-100 AC14 the date is three boxes in one fieldset with the legend "Date of birth" and the hint "For example 12 3 1954"', () => {
    const sets = all(html, (e) => e.tag === 'fieldset');
    expect(sets).toHaveLength(1);
    expect(text(all(sets[0]!, (e) => e.tag === 'legend')[0] ?? null)).toBe('Date of birth');
    expect(all(sets[0]!, (e) => e.tag === 'input')).toHaveLength(3);
    expect(text(sets[0]!)).toContain('For example 12 3 1954');
  });
  it('STORY-100 AC14 the date boxes are numeric (2, 2 and 4 characters), not the native date input', () => {
    const [d, m, y] = ['about-day', 'about-month', 'about-year'].map((id) => byId(html, id));
    expect([d?.attrs.inputmode, m?.attrs.inputmode, y?.attrs.inputmode]).toEqual(['numeric', 'numeric', 'numeric']);
    expect([d?.attrs.maxlength, m?.attrs.maxlength, y?.attrs.maxlength]).toEqual(['2', '2', '4']);
    expect(html).not.toContain('type="date"');
  });
  it('STORY-100 AC14 the ids are in reading order: title, name, day, month, year, reason, button', () => {
    const order = idsOf(html).filter((i) => i.startsWith('about-'));
    expect(order).toEqual(['about-you-title', 'about-name', 'about-day', 'about-month', 'about-year', 'about-reason', 'about-continue']);
  });
});

describe('STORY-100 AC15 a failed save keeps what was typed and lets the person try again', () => {
  const html = render(<AboutYouScreen {...base} initialDate={filled} status="failed" />);
  it('STORY-100 AC15 the banner says "We could not save. Try again." in an alert, the values are still there, Continue is usable', () => {
    expect(text(byId(html, 'about-banner'))).toBe('We could not save. Try again.');
    expect(byId(html, 'about-banner')?.attrs.role).toBe('alert');
    expect(byId(html, 'about-name')?.attrs.value).toBe('Nina Newcomer');
    expect(byId(html, 'about-year')?.attrs.value).toBe('1980');
    expect(isDisabled(byId(html, 'about-continue'))).toBe(false);
  });
  it('STORY-100 AC15 the screen shows no family data on failure: nothing but the form', () => {
    expect(pageText(html)).not.toMatch(/family health records|reports|people/i);
  });
});

describe('STORY-093 pseudo-locale', () => {
  it('STORY-100 every string comes from the catalogue: in en-XA nothing English is left', () => {
    const html = render(<AboutYouScreen {...base} initialDate={filled} status="failed" />, 'en-XA');
    const t = pageText(html);
    for (const s of ['Your name', 'Date of birth', 'Continue', 'We could not save', 'Day', 'Month', 'Year']) expect(t, s).not.toContain(s);
    expect(t).toMatch(/[\u00C0-\u024F]/);
  });
});
