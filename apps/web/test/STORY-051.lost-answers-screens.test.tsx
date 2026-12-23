// STORY-051, LOST-ANSWERS sections 1 to 4, web: what each screen draws when a save got no answer and could not be read back.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { AboutYouScreen } from '../src/AboutYouScreen.tsx';
import { EditEmergencyCard } from '../src/emergency/EditEmergencyCard.tsx';
import { WhoseNotSaved } from '../src/person/PersonSheet.tsx';
import { UploadReview } from '../src/upload/UploadReview.tsx';

const words = (file: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, `../../../packages/i18n/locales/en/${file}.json`), 'utf8'));
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const tag = (html: string, id: string) => new RegExp(`<[a-z0-9]+\\b[^>]*data-testid="${id}"[^>]*>`).exec(html)?.[0] ?? null;
const noop = () => {};

const emergency = (o: Record<string, unknown> = {}) => render(<EditEmergencyCard card={null} canEdit editing online status="unsure" onAdd={noop} onEdit={noop} onChange={noop} onSave={noop} onCancel={noop} {...o} />);
const upload = (o: Record<string, unknown> = {}) => render(<UploadReview person="Asha" result={{ kind: 'photo', beforeBytes: 1, afterBytes: 1, keptPages: 1, removedPages: 0 }} online saving={false} failed={false} unsure onSave={noop} onCancel={noop} {...o} />);

describe('STORY-051 a save that may not have been made', () => {
  it('STORY-051 the emergency card says so above Save, as a status', () => {
    const html = emergency();
    expect(html).toContain(words('emergency').emergency.saveUnsure);
    expect(tag(html, 'ec-save-unsure')).toContain('role="status"');
    expect(html.indexOf('ec-save-unsure')).toBeLessThan(html.indexOf('data-testid="ec-save"'));
    expect(html).not.toContain('ec-save-failed');
  });
  it('STORY-051 About you says so', () => {
    const html = render(<AboutYouScreen initialName="A" today="2026-12-23" status="unsure" onContinue={noop} onOk={noop} />);
    expect(html).toContain(words('family').family.about.unsure);
    expect(tag(html, 'about-unsure')).toContain('role="status"');
    expect(html).not.toContain('about-banner');
  });
  it('STORY-051 the person choice says only that it may not be remembered', () => {
    const html = render(<WhoseNotSaved unsure />);
    expect(html).toContain(words('person').person.unsure);
    expect(tag(html, 'whose-not-saved')).not.toBeNull();
  });
  it('STORY-051 saving a report says so above Save report and describes the button with it', () => {
    const html = upload();
    expect(html).toContain(words('upload').upload.saveUnsure);
    expect(tag(html, 'upload-save')).toContain('aria-describedby="upload-save-unsure"');
    expect(html.indexOf('data-testid="upload-save-unsure"')).toBeLessThan(html.indexOf('data-testid="upload-save"'));
    expect(html).not.toContain('upload-save-failed');
  });
  it('STORY-051 offline, the report screen does not say the file must be chosen again, and Save stays off', () => {
    const html = upload({ online: false });
    expect(html).not.toContain('upload-offline-reason');
    expect(tag(html, 'upload-save')).toContain('aria-disabled="true"');
    expect(tag(html, 'upload-save')).toContain('aria-describedby="upload-save-unsure"');
  });
});
