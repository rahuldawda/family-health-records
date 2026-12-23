// STORY-051 (EC-3): the notice on the form when the card was changed after the draft began, and the line on the card. The words and the order are the mobile designer's. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard } from '@fhr/core';
import { EditEmergencyCard } from '../src/emergency/EditEmergencyCard.tsx';
import { EmergencyCardView } from '../src/emergency/EmergencyCardView.tsx';

const html = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const form = (o: Record<string, unknown> = {}) => html(<EditEmergencyCard card={emptyCard()} canEdit editing online status="idle" changed onSeeNew={() => {}} onDiscardTyped={() => {}} onAdd={() => {}} onEdit={() => {}} onChange={() => {}} onSave={() => {}} onCancel={() => {}} {...o} />);
const at = (s: string, x: string) => { const n = s.indexOf(x); expect(n, x).toBeGreaterThan(-1); return n; };

describe('STORY-051 the card was changed after the draft began (web)', () => {
  it('STORY-051 at the top of the form: title, what happened, See, Delete, the warning, Save over; no ordinary Save', () => {
    const s = form();
    const order = ['This card was changed after you started typing.', 'What you typed is still here. It is not saved.', 'See the new card', 'Delete what I typed', 'The newer changes on the card will be lost, such as a new allergy or medicine.', 'Save over the new card', 'data-testid="ec-cancel"'].map((x) => at(s, x));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(s).not.toContain('data-testid="ec-save"');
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
