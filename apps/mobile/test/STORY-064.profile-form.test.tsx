// STORY-064 AC5, AC9 and the FS-3 / FS-6 screens (UI, mobile). Server render. FS-3 "Add a person" collects name, date of birth and relationship and
// SAVES NOTHING (its button is "Continue"); FS-6 "Record agreement" is where the profile and the person's consent are saved together, and only with the
// capacity and agreement boxes ticked and a method chosen. Contract: docs/testing/SLICE3_ACCEPTANCE.md section 6; copy: docs/design/web/family-setup.md
// FS-3, FS-6 and docs/design/mobile/family-setup.md FS-3, FS-6; text: docs/compliance/consent-texts/managed-7fd51e33.md.
//   AddPersonScreen       apps/mobile/src/AddPersonScreen.tsx       { initialName?, initialDate?, relationship?, showErrors?, online?, today, onContinue, onBack }
//   RecordAgreementScreen apps/mobile/src/RecordAgreementScreen.tsx { name, capacityTicked?, agreedTicked?, method?: 'oral'|'signed_form'|null, showText?,
//                          notSaved?: 'capacity' | 'other' | null, status?: 'idle'|'saving'|'failed', online?, onRead, onCapacity, onAgreed, onMethod, onSave, onBack, onOk }
//   NotAllowedNotice      apps/mobile/src/NotAllowedNotice.tsx      { onBack }  ("Only the owner or a caregiver can add a person")
// Ids: add-title, add-name, add-dob (one typed field), add-relationship-<parent|spouse_or_partner|child|sibling|grandparent|other> (radio rows), add-note, add-continue, add-reason, add-error;
//      agree-title, agree-read, agree-text, agree-capacity, agree-agreed, agree-method-oral, agree-method-form, agree-save, agree-reason, agree-banner,
//      agree-notsaved, agree-notsaved-ok; not-allowed, not-allowed-back.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { consentEntries } from './helpers/consent-text.ts';
import { all, byId, isDisabled, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { AddPersonScreen } = await import('../src/AddPersonScreen.tsx');
const { NotAllowedNotice } = await import('../src/NotAllowedNotice.tsx');
const { RecordAgreementScreen } = await import('../src/RecordAgreementScreen.tsx');


const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const addP = (o: Record<string, unknown> = {}) => render(<AddPersonScreen today="2026-12-20" onContinue={noop} onBack={noop} {...o} />);
const agree = (o: Record<string, unknown> = {}) => render(<RecordAgreementScreen name="Gita" onRead={noop} onCapacity={noop} onAgreed={noop} onMethod={noop} onSave={noop} onBack={noop} onOk={noop} {...o} />);
const filled = { day: '8', month: '8', year: '1948' };

describe('STORY-064 AC9 FS-3 the reasons and the field error', () => {
  it('STORY-064 AC9 an empty name: Continue is disabled with the reason "Add a name first"', () => {
    const html = addP({ initialDate: filled });
    expect(isDisabled(byId(html, 'add-continue'))).toBe(true);
    expect(text(byId(html, 'add-reason'))).toBe('Add a name first');
  });
  it('STORY-064 AC9 a name but no date of birth: the reason is "Add a date of birth"', () => {
    const html = addP({ initialName: 'Gita Grandma' });
    expect(isDisabled(byId(html, 'add-continue'))).toBe(true);
    expect(text(byId(html, 'add-reason'))).toBe('Add a date of birth');
  });
  it('STORY-064 AC9 with the name cleared after trying, the field says "Name is needed"', () => {
    const html = addP({ initialDate: filled, showErrors: true });
    expect(text(byId(html, 'add-error'))).toContain('Name is needed');
  });
  it('STORY-064 AC9 name and date but no relationship: Continue is disabled with the reason "Choose a relationship" (the server refuses a missing relationship)', () => {
    const html = addP({ initialName: 'Gita Grandma', initialDate: filled });
    expect(isDisabled(byId(html, 'add-continue'))).toBe(true);
    expect(text(byId(html, 'add-reason'))).toBe('Choose a relationship');
  });
  it('STORY-064 AC9 the reasons come in the order name, date of birth, relationship; offline comes before all of them', () => {
    expect(text(byId(addP({ initialDate: filled }), 'add-reason'))).toBe('Add a name first');
    expect(text(byId(addP({ initialName: 'Gita Grandma', relationship: 'parent' }), 'add-reason'))).toBe('Add a date of birth');
    expect(text(byId(addP({ initialName: 'Gita Grandma', initialDate: filled, online: false }), 'add-reason'))).toBe('Needs a connection');
  });
  it('STORY-064 AC9 all three given: Continue is enabled, no reason; the button says "Continue", not "Save" (nothing is saved on this screen)', () => {
    const html = addP({ initialName: 'Gita Grandma', initialDate: filled, relationship: 'parent' });
    expect(isDisabled(byId(html, 'add-continue'))).toBe(false);
    expect(byId(html, 'add-reason')).toBeNull();
    expect(text(byId(html, 'add-continue'))).toBe('Continue');
    expect(pageText(html)).not.toMatch(/\bSave\b/);
  });
  it('STORY-064 FS-3 offline: "Needs a connection"', () => {
    const html = addP({ initialName: 'Gita Grandma', initialDate: filled, online: false });
    expect(isDisabled(byId(html, 'add-continue'))).toBe(true);
    expect(text(byId(html, 'add-reason'))).toBe('Needs a connection');
  });
});

describe('STORY-064 / STORY-092 AC4 FS-3 asks the three things and nothing else', () => {
  const html = addP();
  it('STORY-092 AC4 the date of birth is required: one typed field with the label "Date of birth", like FS-1', () => {
    expect(byId(html, 'add-dob')?.tag).toBe('input');
    expect(byId(html, 'add-dob')?.attrs['aria-label']).toBe('Date of birth');
    expect(pageText(html)).toContain('Date of birth');
  });
  it('STORY-064 AC10 "Relationship to you" is a list of exactly Parent, Spouse or partner, Child, Sibling, Grandparent, Other, as radio rows', () => {
    const rows = all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('add-relationship-'));
    expect(rows.map((r) => r.attrs['data-testid'])).toEqual(['add-relationship-parent', 'add-relationship-spouse_or_partner', 'add-relationship-child', 'add-relationship-sibling', 'add-relationship-grandparent', 'add-relationship-other']);
    expect(rows.map((r) => text(r))).toEqual(['Parent', 'Spouse or partner', 'Child', 'Sibling', 'Grandparent', 'Other']);
    expect(rows.every((r) => r.attrs.role === 'radio')).toBe(true);
    expect(pageText(html)).toContain('Relationship to you');
  });
  it('STORY-064 AC10 no sex, blood group or other field; the note says the person does not need a phone', () => {
    expect(all(html, (e) => e.tag === 'input' && e.attrs.type !== 'hidden')).toHaveLength(2);
    expect(pageText(html)).not.toMatch(/\b(sex|gender|blood)\b/i);
    expect(text(byId(html, 'add-note'))).toBe('This person does not need a phone. You can hand their reports over later.');
  });
});

describe('STORY-064 AC5 FS-6 Save waits for both boxes and a method', () => {
  it('STORY-064 AC5 nothing ticked: Save is disabled and the reason is "Tick both boxes to continue" (the consent catalogue string)', () => {
    const html = agree();
    expect(isDisabled(byId(html, 'agree-save'))).toBe(true);
    expect(text(byId(html, 'agree-reason'))).toBe('Tick both boxes to continue');
  });
  it('STORY-064 AC5 only one box ticked: still disabled, same reason', () => {
    for (const o of [{ capacityTicked: true }, { agreedTicked: true }]) {
      const html = agree({ ...o, method: 'oral' });
      expect(isDisabled(byId(html, 'agree-save'))).toBe(true);
      expect(text(byId(html, 'agree-reason'))).toBe('Tick both boxes to continue');
    }
  });
  it('STORY-064 AC5 both ticked but no method: disabled, the reason is "Choose how they agreed"', () => {
    const html = agree({ capacityTicked: true, agreedTicked: true });
    expect(isDisabled(byId(html, 'agree-save'))).toBe(true);
    expect(text(byId(html, 'agree-reason'))).toBe('Choose how they agreed');
  });
  it('STORY-064 AC5 both ticked and a method: Save is enabled, no reason', () => {
    for (const method of ['oral', 'signed_form']) {
      const html = agree({ capacityTicked: true, agreedTicked: true, method });
      expect(isDisabled(byId(html, 'agree-save')), method).toBe(false);
      expect(byId(html, 'agree-reason'), method).toBeNull();
      expect(text(byId(html, 'agree-save'))).toBe('Save');
    }
  });
  it('STORY-064 AC5 the two boxes use the exact strings of the consent text, with the name filled in, and start unticked', () => {
    const html = agree();
    expect(text(byId(html, 'agree-capacity'))).toBe('Gita can understand this and decide for themselves');
    expect(text(byId(html, 'agree-agreed'))).toBe('Gita understood and agreed to all of this');
    for (const id of ['agree-capacity', 'agree-agreed']) {
      const e = byId(html, id);
      expect(e?.attrs['aria-checked'] ?? (e?.attrs.checked !== undefined ? 'true' : 'false')).toBe('false');
    }
  });
  it('STORY-064 AC5 the method is two radios, "They told me, out loud" and "They signed a paper form", none chosen at first; there is no button-press method', () => {
    const html = agree();
    expect(text(byId(html, 'agree-method-oral'))).toBe('They told me, out loud');
    expect(text(byId(html, 'agree-method-form'))).toBe('They signed a paper form');
    expect(all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('agree-method-'))).toHaveLength(2);
    expect(pageText(html)).toContain('How did Gita agree?');
    expect(agree({ method: 'oral' })).toContain('agree-method-oral');
  });
  it('STORY-064 FS-6 title is "<Name>\'s agreement"; the screen has no photo field in slice 3, no "Consent not recorded" and no "ask the owner"', () => {
    const html = agree();
    expect(text(byId(html, 'agree-title'))).toBe('Gita\'s agreement');
    expect(all(html, (e) => e.tag === 'input' && e.attrs.type === 'file')).toHaveLength(0);
    expect(pageText(html)).not.toMatch(/photo|Consent not recorded|I know consent|ask the owner/i);
  });
});

describe('STORY-064 FS-6 the text read aloud is the whole shipped text', () => {
  const entries = consentEntries('managed-7fd51e33', 'Gita');
  const body = entries.filter((e) => /^consent\.managed\.(intro|keep|promise|family|where|notDevice|withdraw|grievance)$/.test(e.key));
  it('STORY-064 FS-6 the file really has the entries intro, keep, promise, family, where, notDevice, withdraw, grievance in this order (guard against a changed text)', () => {
    expect(body.map((e) => e.key.replace('consent.managed.', ''))).toEqual(['intro', 'keep', 'promise', 'family', 'where', 'notDevice', 'withdraw', 'grievance']);
  });
  it('STORY-064 FS-6 "Read this to Gita" opens the text; every entry appears, in file order, with the name filled in', () => {
    const html = agree({ showText: true });
    expect(text(byId(html, 'agree-read'))).toBe('Read this to Gita');
    const shown = text(byId(html, 'agree-text'));
    let at = 0;
    for (const e of body) {
      const i = shown.indexOf(e.text, at);
      expect(i, `missing or out of order: ${e.key}`).toBeGreaterThanOrEqual(at);
      at = i + e.text.length;
    }
    expect(shown).not.toContain('{{');
  });
  it('STORY-064 FS-6 the text is closed until asked for', () => {
    expect(byId(agree(), 'agree-text')).toBeNull();
  });
});

describe('STORY-064 AC5 FS-6 leaving without saving, and the other states', () => {
  it('STORY-064 AC5 leaving without saving says "Nothing was saved. Gita was not added." with one button "OK"', () => {
    const html = agree({ notSaved: 'other' });
    expect(text(byId(html, 'agree-notsaved'))).toBe('Nothing was saved. Gita was not added.');
    expect(text(byId(html, 'agree-notsaved-ok'))).toBe('OK');
  });
  it('STORY-064 AC5 with the capacity box unticked the message adds "This app can add Gita only if they can decide for themselves." and says nothing about asking the owner', () => {
    const html = agree({ notSaved: 'capacity' });
    expect(text(byId(html, 'agree-notsaved'))).toBe('Nothing was saved. Gita was not added. This app can add Gita only if they can decide for themselves.');
    expect(pageText(html)).not.toMatch(/owner|continue anyway/i);
  });
  it('STORY-064 FS-6 saving: "Saving...", disabled; failure: "Nothing was saved. Try again."; offline: "Needs a connection"', () => {
    const ok = { capacityTicked: true, agreedTicked: true, method: 'oral' };
    expect(text(byId(agree({ ...ok, status: 'saving' }), 'agree-save'))).toBe('Saving...');
    expect(isDisabled(byId(agree({ ...ok, status: 'saving' }), 'agree-save'))).toBe(true);
    expect(text(byId(agree({ ...ok, status: 'failed' }), 'agree-banner'))).toBe('Nothing was saved. Try again.');
    expect(byId(agree({ ...ok, status: 'failed' }), 'agree-banner')?.attrs.role).toBe('alert');
    expect(text(byId(agree({ ...ok, online: false }), 'agree-reason'))).toBe('Needs a connection');
    expect(isDisabled(byId(agree({ ...ok, online: false }), 'agree-save'))).toBe(true);
  });
});

describe('STORY-064 / A3 a member or viewer who reaches FS-3, FS-4 or FS-6 by a stale link', () => {
  it('STORY-064 sees "Only the owner or a caregiver can add a person" with Back', () => {
    const html = render(<NotAllowedNotice onBack={noop} />);
    expect(text(byId(html, 'not-allowed'))).toBe('Only the owner or a caregiver can add a person');
    expect(text(byId(html, 'not-allowed-back'))).toContain('Back');
  });
});

describe('STORY-093 pseudo-locale', () => {
  it('STORY-064 FS-3 and FS-6 words are catalogue strings', () => {
    const t = pageText(render(<AddPersonScreen today="2026-12-20" onContinue={noop} onBack={noop} />, 'en-XA')) +
      pageText(render(<RecordAgreementScreen name="Gita" onRead={noop} onCapacity={noop} onAgreed={noop} onMethod={noop} onSave={noop} onBack={noop} onOk={noop} />, 'en-XA'));
    for (const s of ['Relationship to you', 'How did', 'They told me, out loud', 'Add a name first']) expect(t, s).not.toContain(s);
  });
});
