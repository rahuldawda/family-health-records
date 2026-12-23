// STORY-051 (EC-3): the notice on the form when the card was changed after the draft began. The words and the order are the mobile designer's. Synthetic data only.
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard, type CardField, type EmergencyCardInput } from '@fhr/core';

vi.mock('react-native', () => {
  const rec = (name: string) => ({ children, testID, ...others }: Record<string, unknown> & { children?: ReactNode }) =>
    createElement(name === 'Pressable' ? 'button' : name === 'TextInput' ? 'input' : 'div', { 'data-testid': testID as string | undefined, 'data-props': JSON.stringify({ disabled: others['disabled'] }) }, name === 'TextInput' ? undefined : children);
  return { View: rec('View'), Text: rec('Text'), TextInput: rec('TextInput'), Pressable: rec('Pressable'), useColorScheme: () => 'light', AccessibilityInfo: { sendAccessibilityEvent: () => {} } };
});
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

const render = (o: Record<string, unknown> = {}) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><EditEmergencyCard card={emptyCard()} canEdit editing online status="idle" changed={both} onSeeNew={() => {}} onDiscardTyped={() => {}} onAdd={() => {}} onEdit={() => {}} onChange={() => {}} onSave={() => {}} onCancel={() => {}} {...o} /></I18nextProvider>).replace(/<!-- -->/g, '');
const theirs = { bloodGroup: null, allergies: ['Their allergy', 'Second'], conditions: [], medicines: [], contact: { name: 'Ravi', relationship: 'son', phone: '5550199', told: true } };
const both: { card: EmergencyCardInput; conflicts: CardField[] } = { card: theirs, conflicts: ['allergies', 'contact', 'bloodGroup'] };
const none = { card: theirs, conflicts: [] };
const at = (html: string, x: string) => { const n = html.indexOf(x); expect(n, x).toBeGreaterThan(-1); return n; };

describe('STORY-051 the card was changed after the draft began (Android form)', () => {
  it('STORY-051 a field changed by both: See, Delete, the warning, the newer values, then Replace last; no ordinary Save', () => {
    const html = render();
    const order = ['This card was changed after you started typing.', 'What you changed is still here. It is not saved yet. Everything else now shows the new card.', 'See the new card', 'Delete what I typed',
      'You and someone else both changed the parts below. Yours will take the place of what is shown here. To keep any of it, add it in the form first.',
      'Allergies on the new card', 'Their allergy', 'Second', 'Emergency contact on the new card', 'Ravi', 'son', '5550199', 'Blood group on the new card', 'Not recorded', 'Replace these with mine', 'data-testid="ec-bg-none"'].map((x) => at(html, x));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toContain('data-testid="ec-save"');
    expect(html).not.toContain('Save my changes');
  });
  it('STORY-051 nothing changed by both: "Save my changes" first, no warning and no values', () => {
    const html = render({ changed: none });
    const order = ['This card was changed after you started typing.', 'What you changed is still here.', 'Only what you changed will be saved. Other changes on the new card stay.', 'Save my changes', 'See the new card', 'Delete what I typed'].map((x) => at(html, x));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toContain('Allergies on the new card');
    expect(html).not.toContain('Replace these with mine');
    expect(html).not.toContain('data-testid="ec-save"');
  });
  it('STORY-051 while saving, the replace button carries no warning sign', () => {
    const button = (o: Record<string, unknown>) => /data-testid="ec-save-over".*?<\/button>/.exec(render(o))![0];
    expect(button({})).toContain('>!');
    expect(button({ status: 'saving' })).not.toContain('>!');
  });
  it('STORY-051 saving, offline, and a Save over that did not work', () => {
    expect(render({ status: 'saving' })).toContain('Saving...');
    const offline = render({ online: false });
    expect(offline).toContain('Needs a connection to save');
    expect(offline).toMatch(/data-testid="ec-save-over" data-props="\{&quot;disabled&quot;:true/);
    const failed = render({ status: 'failed' });
    expect(failed).toContain('Your last changes were not saved.');
    expect(failed).not.toContain('We could not save. Try again.');
    const unsure = render({ status: 'unsure' });
    expect(unsure).toContain('Your last changes may not be saved.');
    expect(unsure).not.toContain('press Save again');
  });
  it('STORY-051 no notice: the ordinary form', () => {
    const html = render({ changed: undefined });
    expect(html).toContain('data-testid="ec-save"');
    expect(html).not.toContain('ec-changed');
  });
});
