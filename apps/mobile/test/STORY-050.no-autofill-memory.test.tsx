// No field of the emergency card offers what is typed to the phone's autofill service, which would save it outside this app (policy.what.p5, consent.where).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard } from '@fhr/core';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const { elements } = await import('./helpers/upload-rn.tsx');
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

it('STORY-050 every typed field of the emergency card is kept from autofill: allergies, conditions, medicines and the contact', () => {
  const nothing = () => {};
  const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
    <EditEmergencyCard card={null} draft={emptyCard()} canEdit editing online status="idle" onAdd={nothing} onEdit={nothing} onChange={nothing} onSave={nothing} onCancel={nothing} />
  </I18nextProvider>);
  const typed = elements(html).filter((e) => String(e.id).startsWith('ec-input-') && 'maxLength' in e.props);
  expect(typed.map((e) => e.id).sort()).toEqual(['ec-input-allergy', 'ec-input-condition', 'ec-input-contact-name', 'ec-input-contact-phone', 'ec-input-contact-relationship', 'ec-input-medicine']);
  for (const e of typed) expect(e.props.autoComplete, String(e.id)).toBe('off');
});
