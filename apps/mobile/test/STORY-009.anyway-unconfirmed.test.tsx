// STORY-009 with STORY-006: after "Save anyway" got no sure answer, the check screen says so and does not warn again: the report sent may itself be the match, and "Skip" would say nothing was added.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);

const { UploadReview } = await import('../src/upload/UploadReview.tsx');

const words = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/upload.json'), 'utf8')) as { upload: { saveUnsure: string } };
const duplicates = { ok: true as const, matches: [{ documentId: 'doc-1', profileId: 'asha', docDate: '2026-06-14', savedOn: '2026-06-15', inTrash: false, deletedAt: null }] };
const view = (o: Record<string, unknown>) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
    <UploadReview person="Asha" result={{ kind: 'photo', beforeBytes: 1, afterBytes: 1, keptPages: 1, removedPages: 0 }} online saving={false} failed={false} onSave={() => {}} onCancel={() => {}} onSkip={() => {}}
      duplicates={duplicates} suggestions={{ type: 'lab_report', date: '2026-06-14', lab: '', doctor: '', namedId: null }} people={[{ id: 'asha', name: 'Asha' }]} personId="asha" onlyId={null} today="2026-12-23" {...o} />
  </I18nextProvider>,
);
const save = (h: string) => /<[a-z0-9]+\b[^>]*data-testid="upload-save"[^>]*>/i.exec(h)![0];

describe('STORY-009 STORY-006 the check screen after no sure answer', () => {
  it('STORY-009 before the first press the warning holds Save report', () => {
    const h = view({});
    expect(h).toContain('upload-repeat-skip');
    expect(save(h)).toContain('aria-disabled="true"');
  });
  it.each([['waiting for the next press', false], ['while it is asked again', true]] as const)('STORY-009 STORY-006 %s there is no warning and no Skip', (_n, saving) => {
    const h = view({ unsure: true, saving });
    expect(h).not.toContain('upload-repeat');
    expect(h.includes(words.upload.saveUnsure)).toBe(!saving);
    if (!saving) expect(save(h)).not.toContain('aria-disabled="true"');
  });
});
