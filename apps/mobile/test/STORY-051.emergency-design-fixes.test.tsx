// STORY-051 (S5-B3 design review): the no-name Calm sentence, no "Age" line without an age, the disabled other-cards row, the contact sub-labels not read as headings.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { by, elements, pageText } = await import('./helpers/recording-rn.tsx');
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');
const { WhoseCard } = await import('../src/emergency/WhoseCard.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const card = { bloodGroup: 'O+', allergies: [], conditions: [], medicines: [], contact: { name: 'Asha Synthetic', relationship: 'Daughter', phone: '+91 98765 43210', told: true } };
const view = (o: Record<string, unknown> = {}) => render(<EmergencyCardView name="Ravi Synthetic" age={72} look="standard" entry="list" card={card as never} updatedAt="2026-12-19T08:30:00.000Z" status="online" canEdit={false} canDial onCall={noop} onEdit={noop} onRetry={noop} onCopyRetry={noop} onBack={noop} {...o} />);

describe('STORY-051 design review fixes (Android)', () => {
  it('STORY-051 Calm, no card: no hole in the sentence when no name is known', () => {
    const t = by(view({ card: null, look: 'calm' }), 'ec-empty')!.text; expect(t).toContain('Ask your family or switch'); expect(t).not.toMatch(/Ask\s+or/);
    expect(by(view({ card: null, look: 'calm', ownerName: 'Olive Owner' }), 'ec-empty')!.text).toContain('Ask Olive Owner or switch');
  });
  it('STORY-051 the contact has one heading and no labels', () => {
    const html = view(); const headers = elements(html).filter((e) => e.props.accessibilityRole === 'header').map((e) => e.text);
    expect(headers).toContain('Emergency contact'); expect(elements(html).map((e) => e.text)).not.toContain('Phone'); expect(elements(html).map((e) => e.text)).not.toContain('Relationship');
    expect(pageText(html)).toMatch(/Asha Synthetic\W+Daughter/);
  });
  it('STORY-051 a person with no age has no "Age" text in the row or its TalkBack label; the other-cards row reads as disabled', () => {
    const html = render(<WhoseCard rows={[{ profileId: 'p1', name: 'Kid', age: null, isYou: false, available: true }] as never} look="standard" onOpen={noop} onBack={noop} othersOnline />);
    expect(html).not.toMatch(/Age/); expect(by(html, 'ec-person-p1')!.props.accessibilityLabel).toBe('Kid');
    expect(by(html, 'ec-others-offline')!.props.accessibilityState).toEqual({ disabled: true });
  });
});

describe('STORY-051 adding the first card (Android)', () => {
  it('STORY-051 no card, an editor in Standard: "Add emergency card" (ec-add); Calm, a non-editor, or a card present: none', () => {
    const add = by(view({ card: null, canEdit: true }), 'ec-add')!; expect(add).toBeDefined(); expect(add.props.accessibilityLabel).toBe('Add emergency card');
    expect(by(view({ card: null, canEdit: false }), 'ec-add')).toBeUndefined(); expect(by(view({ card: null, canEdit: true, look: 'calm' }), 'ec-add')).toBeUndefined(); expect(by(view({ canEdit: true }), 'ec-add')).toBeUndefined();
  });
});
