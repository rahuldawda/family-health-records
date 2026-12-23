// STORY-051 (EC-3): the notice on the form when the card was changed after the draft began, and the line on the card. The words and the order are the mobile designer's. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard, type CardField, type EmergencyCardInput } from '@fhr/core';
import { EditEmergencyCard } from '../src/emergency/EditEmergencyCard.tsx';
import { EmergencyCardView } from '../src/emergency/EmergencyCardView.tsx';

const html = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const form = (o: Record<string, unknown> = {}) => html(<EditEmergencyCard card={emptyCard()} canEdit editing online status="idle" changed={both} onSeeNew={() => {}} onDiscardTyped={() => {}} onAdd={() => {}} onEdit={() => {}} onChange={() => {}} onSave={() => {}} onCancel={() => {}} {...o} />);
const theirs = { bloodGroup: null, allergies: ['Their allergy', 'Second'], conditions: [], medicines: [], contact: { name: 'Ravi', relationship: 'son', phone: '5550199', told: true } };
const both: { card: EmergencyCardInput; conflicts: CardField[] } = { card: theirs, conflicts: ['allergies', 'contact', 'bloodGroup'] };
const none = { card: theirs, conflicts: [] };
const at = (s: string, x: string) => { const n = s.indexOf(x); expect(n, x).toBeGreaterThan(-1); return n; };

describe('STORY-051 the card was changed after the draft began (web)', () => {
  it('STORY-051 a field changed by both: See, Delete, the warning, the newer values, then Replace last; no ordinary Save', () => {
    const html = form();
    const order = ['This card was changed after you started typing.', 'What you changed is still here. It is not saved yet. Everything else now shows the new card.', 'See the new card', 'Delete what I typed',
      'You and someone else both changed the parts below. Yours will take the place of what is shown here. To keep any of it, add it in the form first.',
      'Allergies on the new card', 'Their allergy', 'Second', 'Emergency contact on the new card', 'Ravi', 'son', '5550199', 'Blood group on the new card', 'Not recorded', 'Replace these with mine', 'data-testid="ec-cancel"'].map((x) => at(html, x));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toContain('data-testid="ec-save"');
    expect(html).not.toContain('Save my changes');
  });
  it('STORY-051 nothing changed by both: "Save my changes" first, no warning and no values', () => {
    const html = form({ changed: none });
    const order = ['This card was changed after you started typing.', 'What you changed is still here.', 'Only what you changed will be saved. Other changes on the new card stay.', 'Save my changes', 'See the new card', 'Delete what I typed'].map((x) => at(html, x));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toContain('Allergies on the new card');
    expect(html).not.toContain('Replace these with mine');
    expect(html).not.toContain('data-testid="ec-save"');
  });
  it('STORY-051 the notice title is a title, not a field label', () => {
    expect(form()).toMatch(/<h2[^>]*class="block-title"[^>]*>This card was changed/);
  });
  it('STORY-051 while saving, the replace button carries no warning sign', () => {
    const button = (o: Record<string, unknown>) => /data-testid="ec-save-over".*?<\/button>/.exec(form(o))![0];
    expect(button({})).toContain('>!');
    expect(button({ status: 'saving' })).not.toContain('>!');
  });
  it('STORY-051 saving, offline, and a Save over that did not work', () => {
    expect(form({ status: 'saving' })).toContain('Saving...');
    expect(form({ online: false })).toContain('Needs a connection to save');
    expect(form({ online: false })).toMatch(/data-testid="ec-save-over"[^>]*aria-disabled="true"/);
    const failed = form({ status: 'failed' });
    expect(failed).toContain('Your last changes were not saved.');
    expect(failed).not.toContain('We could not save. Try again.');
  });
  it('STORY-051 the line on the card names "Edit card" only when that button is drawn', () => {
    const view = (canEdit: boolean) => html(<EmergencyCardView name="Ravi" age={72} look="standard" entry="list" card={{ ...emptyCard(), allergies: ['x'] }} updatedAt={null} status="online" canEdit={canEdit} saveProblem="changed" />);
    expect(view(true)).toContain('What you typed is not saved, because the card was changed. Press Edit card to choose what to do.');
    expect(view(false)).toContain('What you typed is not saved, because the card was changed.');
    expect(view(false)).not.toContain('Press Edit card');
  });
});
