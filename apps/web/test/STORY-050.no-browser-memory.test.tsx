// "Nothing about your records is saved in this browser" (consent.where.browser): no field of the emergency card lets the browser remember what is typed.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard } from '@fhr/core';
import { EditEmergencyCard } from '../src/emergency/EditEmergencyCard.tsx';

it('STORY-050 every typed field of the emergency card tells the browser not to remember it: allergies, conditions, medicines and the contact', () => {
  const noop = () => {};
  const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
    <EditEmergencyCard card={emptyCard()} canEdit editing online status="idle" onAdd={noop} onEdit={noop} onChange={noop} onSave={noop} onCancel={noop} />
  </I18nextProvider>);
  const typed = (html.match(/<input[^>]*>/g) ?? []).filter((i) => /type="(text|tel)"/.test(i));
  expect(typed).toHaveLength(6);
  for (const i of typed) expect(i).toMatch(/autoComplete="off"/i);
});
