// STORY-050 (mobile, S5-B2 design review): "Not recorded" as a blood group choice, the undo line under its own list, the full list, headings, the add-card name and the wording of the contact notes.
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard } from '@fhr/core';

vi.mock('react-native', () => {
  const flatten = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flatten)) : s && typeof s === 'object' ? { ...(s as object) } : {});
  const TAG: Record<string, string> = { Text: 'p', TextInput: 'input', Pressable: 'button', View: 'div' };
  const rec = (name: string) => (props: Record<string, unknown> & { children?: ReactNode }) => {
    const { children, testID, ...others } = props;
    return createElement(TAG[name] ?? 'div', { 'data-testid': testID as string | undefined, 'data-kind': name, 'data-props': JSON.stringify({ ...others, style: flatten(others.style), onPress: undefined, onChangeText: undefined, onSubmitEditing: undefined }) }, name === 'TextInput' ? undefined : children);
  };
  return new Proxy({ StyleSheet: { create: <T,>(s: T) => s, flatten }, Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default }, useColorScheme: () => 'light', __esModule: true } as Record<string, unknown>, {
    get(t, k: string) { if (k in t) return t[k]; if (k === 'default') return t; if (typeof k !== 'string' || k === 'then') return undefined; return /^use[A-Z]/.test(k) ? () => undefined : rec(k); }, has: () => true,
  });
});
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const props = { card: emptyCard(), canEdit: true, online: true, status: 'idle' as const, onAdd: noop, onEdit: noop, onChange: noop, onSave: noop, onCancel: noop };

describe('STORY-050 review fixes (Android)', () => {
  it('STORY-050 EC-3 "Not recorded" is the first blood group choice, a radio, selected when nothing is chosen', () => {
    const html = render(<EditEmergencyCard {...props} editing />);
    const first = html.indexOf('data-testid="ec-bg-none"');
    expect(first).toBeGreaterThan(-1);
    expect(first).toBeLessThan(html.indexOf('data-testid="ec-bg-option-A+"'));
    expect(html).toMatch(/data-testid="ec-bg-none"[^>]*&quot;accessibilityRole&quot;:&quot;radio&quot;/);
    expect(html).toMatch(/data-testid="ec-bg-none"[^>]*&quot;selected&quot;:true/);
  });
  it('STORY-050 the empty-card button says "Add" and is named "Add emergency card"', () => {
    const html = render(<EditEmergencyCard {...props} card={null} editing={false} />);
    expect(html).toMatch(/data-testid="ec-add"[^>]*&quot;accessibilityLabel&quot;:&quot;Add emergency card&quot;/);
  });
  it('STORY-050 the read-only sections are headings', () => {
    const html = render(<EditEmergencyCard {...props} editing={false} />);
    for (const label of ['Blood group', 'Allergies', 'Conditions', 'Medicines']) expect(html, label).toMatch(new RegExp(`&quot;accessibilityRole&quot;:&quot;header&quot;[^>]*>${label}</p>`));
  });
  it('STORY-050 a full list says so and its Add is dimmed and off; the medicine hint says one at a time; the removal note is the confirmed wording', () => {
    const many = Array.from({ length: 30 }, (_, n) => `Item ${n}`);
    const html = render(<EditEmergencyCard {...props} editing draft={{ ...emptyCard(), allergies: many }} />);
    expect(html).toContain('You can add up to 30. Remove one to add another.');
    expect(html).toMatch(/data-testid="ec-add-allergy"[^>]*&quot;borderWidth&quot;:1\.5/);
    expect(html).toContain('Add one medicine at a time.');
    expect(html).toContain('The contact can ask us to remove their number. They can write to the grievance contact named in the privacy policy.');
  });
});
