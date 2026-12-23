// STORY-051, LOST-ANSWERS sections 1 to 4, Android: what each screen draws when a save got no answer and could not be read back, and the note after the app lock closed such a flow.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { by } = await import('./helpers/recording-rn.tsx');
const { AboutYouScreen } = await import('../src/AboutYouScreen.tsx');
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');
const { WhoseNotSaved } = await import('../src/person/PersonSheet.tsx');
const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { DroppedNote } = await import('../src/upload/UploadNotes.tsx');

const words = (file: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, `../../../packages/i18n/locales/en/${file}.json`), 'utf8'));
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const upload = (o: Record<string, unknown> = {}) => render(<UploadReview person="Asha" result={{ kind: 'photo', beforeBytes: 1, afterBytes: 1, keptPages: 1, removedPages: 0 }} online saving={false} failed={false} unsure onSave={noop} onCancel={noop} {...o} />);

describe('STORY-051 a save that may not have been made', () => {
  it('STORY-051 the emergency card says so, politely and not as an error', () => {
    const html = render(<EditEmergencyCard card={null} canEdit editing online status="unsure" onAdd={noop} onEdit={noop} onChange={noop} onSave={noop} onCancel={noop} />);
    const line = by(html, 'ec-save-unsure')!;
    expect(line.text).toBe(words('emergency').emergency.saveUnsure);
    expect(line.props.accessibilityLiveRegion).toBe('polite');
    expect(line.props.accessibilityRole).toBeUndefined();
    expect(by(html, 'ec-save-failed')).toBeUndefined();
  });
  it('STORY-051 About you says so', () => {
    const html = render(<AboutYouScreen initialName="A" today="2026-12-23" status="unsure" onContinue={noop} onOk={noop} />);
    expect(by(html, 'about-unsure')!.text).toBe(words('family').family.about.unsure);
    expect(by(html, 'about-banner')).toBeUndefined();
  });
  it('STORY-051 the person choice says only that it may not be remembered', () => {
    expect(by(render(<WhoseNotSaved unsure />), 'whose-not-saved')!.text).toBe(words('person').person.unsure);
  });
  it('STORY-051 saving a report says so and Save report is described by it', () => {
    const html = upload();
    expect(by(html, 'upload-save-unsure')!.text).toBe(words('upload').upload.saveUnsure);
    expect(by(html, 'upload-save')!.props.accessibilityHint).toBe(words('upload').upload.saveUnsure);
    expect(by(html, 'upload-save-failed')).toBeUndefined();
  });
  it('STORY-051 offline, the report screen does not say the file must be chosen again, and Save stays off', () => {
    const html = upload({ online: false });
    expect(by(html, 'upload-offline-reason')).toBeUndefined();
    expect((by(html, 'upload-save')!.props.accessibilityState as { disabled?: boolean }).disabled).toBe(true);
    expect(by(html, 'upload-save')!.props.accessibilityHint).toBe(words('upload').upload.saveUnsure);
  });
  it('STORY-051 the lock closed a flow whose report may be saved: the note says to look in Reports', () => {
    expect(by(render(<DroppedNote unsure onDismiss={noop} />), 'upload-dropped')!.text).toBe(words('upload').upload.droppedUnsure);
    expect(by(render(<DroppedNote onDismiss={noop} />), 'upload-dropped')!.text).toBe(words('upload').upload.droppedByLock);
  });
});
