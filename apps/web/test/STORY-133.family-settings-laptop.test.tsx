// STORY-133 (web): Family and Settings on a laptop in the new look. Made-up people.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { LaptopFamily, type LaptopPerson } from '../src/LaptopFamily.tsx';
import { LaptopSettings } from '../src/LaptopSettings.tsx';
import { initials } from '../src/look/initials.ts';

const i18n = createI18n({ locale: 'en-IN' });
const draw = (el: ReactElement) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}>{el}</I18nextProvider>);
const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const noop = () => {};
const people: LaptopPerson[] = [
  { id: 'b', name: 'Lakshmi Rao', age: 74, hasSignIn: false, relationship: 'parent', born: '1952-05-02' },
  { id: 'a', name: 'Asha Rao', age: 46, isYou: true, hasSignIn: true, role: 'owner', born: '1980-03-12' },
  { id: 'c', name: 'Meera Rao', age: 15, hasSignIn: false, waiting: true, relationship: 'child', born: '2011-04-01' },
];
const family = (o: Partial<Parameters<typeof LaptopFamily>[0]> = {}) => draw(<LaptopFamily role="owner" people={people} online onOpenPerson={noop} onApprove={noop} onAdd={noop} onInvite={noop} onRoles={noop} onRequests={noop} onLeave={noop} onShow={noop} {...o} />);

describe('STORY-133 Family on a laptop (web)', () => {
  it('STORY-133 AC19 the people are one list, you first, and the chosen one stands beside it with the ways to results, reports and card', () => {
    const html = family();
    expect(html.match(/role="option"/g)).toHaveLength(3); expect(html.match(/aria-selected="true"/g)).toHaveLength(1); expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(text(html)).toContain('AR Asha Rao (you)'); expect(text(html)).toMatch(/LR Lakshmi Rao Parent .*74 No phone/);
    expect(text(html)).toContain('Born 12 Mar 1980, 46'); for (const to of ['home', 'reports', 'emergency']) expect(html).toContain(`data-testid="family-to-${to}"`);
  });
  it('STORY-133 AC19 a child who waits has no results to go to, and the owner can approve', () => {
    const html = family({ people: [people[2]!] });
    expect(html).not.toContain('family-to-home'); expect(html).toContain('data-testid="family-approve-c"');
    expect(family({ people: [people[2]!], role: 'member' })).not.toContain('family-approve-c');
  });
  it('STORY-133 AC19 controls a role may not use are not drawn', () => {
    const viewer = family({ role: 'viewer' });
    for (const id of ['family-add', 'family-invite', 'family-roles', 'family-requests']) { expect(viewer).not.toContain(`data-testid="${id}"`); expect(family({ leaveRequests: 2 })).toContain(`data-testid="${id}"`); }
    expect(viewer).toContain('data-testid="family-leave"'); expect(family({ role: 'caregiver' })).toContain('data-testid="family-add"');
  });
  it('STORY-133 AC19 the circle has the letters of the first and the last name, in any script', () => {
    for (const [name, two] of [['Asha Rao', 'AR'], ['asha devi rao', 'AR'], ['Asha', 'A'], ['किरण राव', 'किरा'], ['  ', '']]) expect(initials(name!), name).toBe(two);
  });
});

describe('STORY-133 Settings on a laptop (web)', () => {
  const html = draw(<LaptopSettings account={{ name: 'Asha Rao', email: 'asha@example.invalid', onSignOut: noop }} uiMode="standard" onLook={noop} />);
  it('STORY-133 AC20 colour, light or dark, and the size are chosen here, and one of each is', () => {
    expect(html.match(/role="radiogroup"/g)).toHaveLength(3); expect(html.match(/checked=""/g)).toHaveLength(3);
    expect(text(html)).toContain('Green Wine Blue Graphite Light or dark Same as device Light Dark');
  });
  it('STORY-133 AC20 the account follows: who, privacy, a copy of the data, sign out and delete', () => {
    expect(text(html)).toMatch(/Your account Asha Rao asha@example\.invalid Your privacy .*Sign out .*Delete my account$/);
    for (const href of ['/settings/privacy', '/settings/privacy/download', '/settings/about', '/settings/privacy/delete']) expect(html).toContain(`href="${href}"`);
  });
});
