// STORY-051 (EC-3): the notice on the form when the card was changed after the draft began. The words and the order are the mobile designer's. Synthetic data only.
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard } from '@fhr/core';

vi.mock('react-native', () => {
  const rec = (name: string) => ({ children, testID, ...others }: Record<string, unknown> & { children?: ReactNode }) =>
    createElement(name === 'Pressable' ? 'button' : name === 'TextInput' ? 'input' : 'div', { 'data-testid': testID as string | undefined, 'data-props': JSON.stringify({ disabled: others['disabled'] }) }, name === 'TextInput' ? undefined : children);
  return { View: rec('View'), Text: rec('Text'), TextInput: rec('TextInput'), Pressable: rec('Pressable'), useColorScheme: () => 'light', AccessibilityInfo: { sendAccessibilityEvent: () => {} } };
});
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

const render = (o: Record<string, unknown> = {}) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><EditEmergencyCard card={emptyCard()} canEdit editing online status="idle" changed onSeeNew={() => {}} onDiscardTyped={() => {}} onAdd={() => {}} onEdit={() => {}} onChange={() => {}} onSave={() => {}} onCancel={() => {}} {...o} /></I18nextProvider>).replace(/<!-- -->/g, '');
const at = (html: string, x: string) => { const n = html.indexOf(x); expect(n, x).toBeGreaterThan(-1); return n; };

describe('STORY-051 the card was changed after the draft began (Android form)', () => {
  it('STORY-051 at the top of the form: title, what happened, See, Delete, the warning, Save over; no ordinary Save', () => {
    const html = render();
    const order = ['This card was changed after you started typing.', 'What you typed is still here. It is not saved.', 'See the new card', 'Delete what I typed', 'The newer changes on the card will be lost, such as a new allergy or medicine.', 'Save over the new card', 'data-testid="ec-bg-none"'].map((x) => at(html, x));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toContain('data-testid="ec-save"');
    expect(html).toContain('data-testid="ec-cancel"');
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
    const html = render({ changed: false });
    expect(html).toContain('data-testid="ec-save"');
    expect(html).not.toContain('ec-changed');
  });
});
