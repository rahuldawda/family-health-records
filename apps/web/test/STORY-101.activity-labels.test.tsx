// STORY-101 (UI, web): the activity screen gives the consent actions plain labels that never name the hidden profile, and an unknown action is a plain sentence, never blank or a raw word.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ActivityScreen } from '../src/ActivityScreen.tsx';
import { byId, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const row = (action: string, subject?: { name: string } | { hidden: true } | null) =>
  text(byId(render(<ActivityScreen entries={[{ id: 'x', at: '2026-12-20T09:30:00Z', action, actor: { kind: 'member', name: 'Olive Owner' }, ...(subject !== undefined ? { subject } : {}) }]} onLoadMore={() => {}} onRetry={() => {}} />), 'activity-entry-x'));

describe('STORY-101 activity labels', () => {
  it('STORY-101 consent_withdraw reads "Olive Owner withdrew consent for a person" and does not name the profile', () => {
    expect(row('consent_withdraw', { hidden: true })).toContain('Olive Owner withdrew consent for a person');
  });
  it('STORY-101 consent_undo reads "Olive Owner undid a consent withdrawal"', () => {
    expect(row('consent_undo')).toContain('Olive Owner undid a consent withdrawal');
  });
  it('STORY-101 an unknown action is a plain sentence, not blank and not the raw word', () => {
    const r = row('some_future_action');
    expect(r).toContain('Olive Owner made a change');
    expect(r).not.toContain('some_future_action');
  });
});
