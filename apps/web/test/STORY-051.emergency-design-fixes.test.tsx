// STORY-051 (S5-B3 design review): the sentence with no name, the h3 sub-labels, the no-calls line, the age line and Back on the list, and the bar that does not mark "More" on the emergency pages.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { EmergencyCardView } from '../src/emergency/EmergencyCardView.tsx';
import { WhoseCard } from '../src/emergency/WhoseCard.tsx';
import { AppNav } from '../src/AppNav.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const card = { bloodGroup: 'O+', allergies: [], conditions: [], medicines: [], contact: { name: 'Asha Synthetic', relationship: 'Daughter', phone: '+91 98765 43210', told: true } };
const view = (o: Record<string, unknown> = {}) => render(<EmergencyCardView name="Ravi Synthetic" age={72} look="standard" entry="list" card={card as never} updatedAt="2026-12-19T08:30:00.000Z" status="online" canEdit={false} {...o} />);

describe('STORY-051 design review fixes (web)', () => {
  it('STORY-051 Calm, no card: the sentence names the person to ask, or says "your family" when no name is known (never a hole)', () => {
    expect(view({ card: null, look: 'calm', ownerName: 'Olive Owner' })).toContain('Ask Olive Owner or switch');
    const none = view({ card: null, look: 'calm' }); expect(none).toContain('Ask your family or switch'); expect(none).not.toMatch(/Ask\s+or/);
  });
  it('STORY-051 STORY-133 AC9 the parts of the card are h3 under the name, what stands beside it is h2, and the number is there to read and copy where the computer cannot call', () => {
    const html = view({ laptop: true }); expect(html).toMatch(/<h2[^>]*data-testid="ec-title"[^>]*>Ravi Synthetic<\/h2>/);
    expect([...html.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1])).toEqual(['Blood group', 'Allergies', 'Emergency contact']);
    expect([...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((m) => m[1])).toEqual(['Ravi Synthetic', 'Conditions', 'Medicines']);
    expect(html).toMatch(/data-testid="ec-contact-phone"[^>]*>(?:<a[^>]*>)?\+91 98765 43210</);
  });
  it('STORY-051 a person with no age shows no "Age" text, and the list has a Back', () => {
    const html = render(<WhoseCard rows={[{ profileId: 'p1', name: 'Kid', age: null, isYou: false, available: true }]} look="calm" onOpen={() => {}} onBack={() => {}} />);
    expect(html).not.toMatch(/Age/); expect(html).toContain('data-testid="ec-back"'); expect(html).toContain('ec-initial');
  });
  it('STORY-051 on the emergency pages the Standard bar marks neither Home nor More as current', () => {
    for (const route of ['emergency', 'emergencyPerson'] as const) expect(render(<AppNav route={route}>x</AppNav>)).not.toContain('aria-current');
  });
});

describe('STORY-051 adding the first card (web)', () => {
  it('STORY-051 no card, an editor in Standard: "Add emergency card" (ec-add); Calm, a non-editor, or a card present: none', () => {
    expect(view({ card: null, canEdit: true })).toContain('data-testid="ec-add"');
    expect(view({ card: null, canEdit: true })).toContain('Add emergency card');
    expect(view({ card: null, canEdit: false })).not.toContain('ec-add'); expect(view({ card: null, canEdit: true, look: 'calm' })).not.toContain('ec-add'); expect(view({ canEdit: true })).not.toContain('ec-add');
  });
});

describe('STORY-051 the save line names "Edit" only when that button is drawn (web)', () => {
  const line = (o: Record<string, unknown>) => /data-testid="ec-save-problem">([^<]*)</.exec(view(o))?.[1];
  it('STORY-051 with the button: the sentence says to press it', () => {
    expect(line({ saveProblem: 'failed', canEdit: true })).toBe('Not saved. Press Edit, then Save.');
    expect(line({ saveProblem: 'unsure', canEdit: true })).toBe('This may not be saved. Press Edit, then Save.');
  });
  it('STORY-051 without it (loading, load failed, no card yet, no right to edit): the sentence names no button', () => {
    for (const o of [{ status: 'loading', canEdit: true }, { status: 'failed', canEdit: true }, { card: null, canEdit: true }, { canEdit: false }]) {
      expect(line({ saveProblem: 'failed', ...o })).toBe('Your last changes were not saved.');
      expect(line({ saveProblem: 'unsure', ...o })).toBe('Your last changes may not be saved.');
    }
  });
  it('STORY-051 a load that failed says so about this card, not about the family', () => {
    expect(view({ status: 'failed' })).toContain('This did not load.');
  });
});
