// STORY-109 (web): AC2 (Your privacy shows the contact next to how to complain), AC4 (the link opens the mail app with the address only; the address is also plain text), AC6 (never half a contact).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ConsentSettings } from '../src/ConsentSettings.tsx';
import { PrivacyContact } from '../src/PrivacyContact.tsx';
import { DeleteAccountPage, PolicyPage } from '../src/PublicPages.tsx';

const NAME = 'Example Contact';
const EMAIL = 'privacy@family.example';
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const set = (name?: string, email?: string) => { vi.stubEnv('VITE_PRIVACY_CONTACT_NAME', name); vi.stubEnv('VITE_PRIVACY_CONTACT_EMAIL', email); };
const settings = (role?: 'owner' | 'caregiver' | 'member' | 'viewer') => render(<ConsentSettings agreedAt="2026-12-19T10:00:00Z" policyVersion="privacy-v1" onDeleteAccount={() => {}} role={role} />);
beforeEach(() => set(NAME, EMAIL));
afterEach(() => vi.unstubAllEnvs());

describe('STORY-109 AC-1 and AC-3 the public pages', () => {
  it('STORY-109 AC-1 /privacy holds the name, email and link inside "Who runs this app"', () => {
    const who = /<section id="who"[\s\S]*?<\/section>/.exec(render(<PolicyPage />))?.[0] ?? '';
    for (const x of ['data-testid="privacy-contact-name"', NAME, EMAIL, `href="mailto:${EMAIL}"`]) expect(who).toContain(x);
  });
  it('STORY-109 AC-3 /delete-account shows who to write to under "How to ask", above the Privacy policy link', () => {
    const html = render(<DeleteAccountPage />);
    const at = ['How to ask', 'data-testid="privacy-contact-name"', EMAIL, `href="mailto:${EMAIL}"`, 'data-testid="delete-privacy-link"'].map((x) => html.indexOf(x));
    expect(at.every((x) => x >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  it('STORY-109 AC-3 /delete-account links to the Privacy page', () => {
    expect(render(<DeleteAccountPage />)).toMatch(/<a [^>]*href="\/privacy"[^>]*data-testid="delete-privacy-link"|<a [^>]*data-testid="delete-privacy-link"[^>]*href="\/privacy"/);
  });
});

describe('STORY-109 AC-2 Your privacy', () => {
  it('STORY-109 AC-2 shows the name and email right after how to complain, for every role', () => {
    for (const role of ['owner', 'caregiver', 'member', 'viewer', undefined] as const) {
      const html = settings(role);
      const at = ['How to complain', 'data-testid="privacy-contact-name"', 'data-testid="privacy-contact-email"', 'Correct anything wrong'].map((x) => html.indexOf(x));
      expect(at.every((x) => x >= 0), String(role)).toBe(true);
      expect(at).toEqual([...at].sort((a, b) => a - b));
      expect(html).toContain(NAME); expect(html).toContain(EMAIL);
    }
  });
});

describe('STORY-109 AC-4 using it', () => {
  it('STORY-109 AC-4 the link holds the address only, its spoken name says what it does, and the address is plain text outside the link', () => {
    const html = settings();
    expect(html.match(/href="mailto:[^"]*"/g)).toEqual([`href="mailto:${EMAIL}"`]);
    // spoken: the words on the link, then the person's name
    const [, linkId, nameId] = /id="([^"]+)" aria-labelledby="\1 ([^"]+)"/.exec(html)!;
    expect(linkId).not.toBe(nameId);
    expect(html).toContain(`<span id="${nameId}" data-testid="privacy-contact-name">${NAME}</span>`);
    expect(html).toMatch(new RegExp(`<span data-testid="privacy-contact-email">${EMAIL.replaceAll('.', '\\.')}</span>`));
  });
  it('STORY-109 AC-4 characters in the address cannot add a subject or a body', () => {
    set(NAME, 'a@family.example?subject=x&body=y');
    const href = /href="(mailto:[^"]*)"/.exec(render(<PrivacyContact />))![1]!;
    expect(href).not.toMatch(/[?&#]/);
  });
});

describe('STORY-109 AC-6 not set', () => {
  for (const [label, name, email] of [['both missing', undefined, undefined], ['both empty', '', ''], ['no name', '  ', EMAIL], ['no email', NAME, '']] as const) {
    it(`STORY-109 AC-6 ${label}: says it is not set in this build; no half contact, no "undefined", no link`, () => {
      set(name, email);
      const html = settings();
      expect(html).toContain('The contact details are missing in this version of the app.');
      expect(html).not.toContain('undefined'); expect(html).not.toContain('mailto:');
      expect(html).not.toContain(NAME); expect(html).not.toContain(EMAIL);
      expect(html).not.toContain('data-testid="privacy-contact-name"');
    });
  }
});
