// STORY-006 AC3 and AC10 (Android, design decision 123): the phone's port says whether nothing was to do or something failed, and the check screen shows exactly one size line.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { PDFDocument } from '@cantoo/pdf-lib';
import { pagesOf } from '../../../packages/core/test/golden/removal-harness.ts';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const { by } = await import('./helpers/upload-rn.tsx');
const { phoneUpload } = await import('../src/upload/ports.ts');
const { UploadReview } = await import('../src/upload/UploadReview.tsx');
type Deps = Parameters<typeof phoneUpload>[0];

const FX18 = new Uint8Array(readFileSync(join(import.meta.dirname, '../../../fixtures/reports/fx18-cover-summary-blank-removed-digital/report.pdf')));
async function optimise(bytes: Uint8Array, engines: Partial<Deps['engines']> = {}) {
  const text = await pagesOf(bytes);
  const d: Deps = {
    api: {} as never, token: async () => 't',
    engines: {
      prepare: async () => ({ ok: true, bytes: Uint8Array.of(1), pageCount: 3 }),
      positioned: async () => text.map((p) => ({ page: p.text.page, width: p.text.width, height: p.text.height, items: p.text.items })),
      ...engines,
    },
    writeTemp: async () => ({ path: '/tmp/engine-1', remove: async () => {} }), digest: async () => 'ab', put: async () => true,
  };
  return phoneUpload(d).ports.engines.optimise(bytes, bytes);
}

describe('STORY-006 AC10 the phone port says whether nothing was to do or something failed', () => {
  it('STORY-006 AC3 no page to take out', async () => {
    const doc = await PDFDocument.load(FX18); doc.removePage(2);
    expect(await optimise(await doc.save())).toEqual({ ok: false, reason: 'nothing_to_remove' });
  });
  it('STORY-006 AC10 a removal the engine refuses is a failure', async () => {
    expect(await optimise(FX18, { prepare: async () => ({ ok: false, reason: 'timeout' }) })).toEqual({ ok: false, reason: 'timeout' });
  });
  it('STORY-006 AC10 pages that cannot be looked at are a failure', async () => {
    const r = await optimise(FX18, { positioned: async () => [] });
    expect(r.ok).toBe(false);
    expect((r as { reason?: string }).reason).not.toBe('nothing_to_remove');
  });
});

describe('STORY-006 AC5 exactly one size line on the check screen', () => {
  const i18n = createI18n({ locale: 'en-IN' }).instance;
  const ids = ['upload-same-size', 'upload-made-smaller', 'upload-not-optimised', 'upload-photos-as-is'];
  const draw = (kind: 'same_size' | 'made_smaller' | 'not_optimised' | 'photo', look: 'standard' | 'calm', beforeBytes = 400_000, afterBytes = 390_000) => renderToString(
    <I18nextProvider i18n={i18n}><UploadReview person="A" look={look} online saving={false} failed={false} onSave={() => {}} onCancel={() => {}} result={{ kind, beforeBytes, afterBytes, keptPages: 2, removedPages: 0 }} /></I18nextProvider>).replace(/<!-- -->/g, '');
  it.each(['standard', 'calm'] as const)('STORY-006 AC5 %s', (look) => {
    for (const [kind, id] of [['same_size', ids[0]], ['made_smaller', ids[1]], ['not_optimised', ids[2]], ['photo', ids[3]]] as const) {
      const html = draw(kind, look);
      expect(ids.filter((i) => by(html, i!) !== undefined), kind).toEqual([id]);
    }
    expect(by(draw('same_size', look), 'upload-same-size')!.text).toBe('File size: 390 KB. It stays about the same.');
  });
  it.each([['4 KB', 4_400, 3_900], ['1.11 MB', 1_114_000, 1_106_000]])('STORY-006 AC5 both sizes read "%s": the same-size line, never "Made smaller: A to A"', (shown, before, after) => {
    const html = draw('made_smaller', 'standard', before, after);
    expect(ids.filter((i) => by(html, i!) !== undefined)).toEqual(['upload-same-size']);
    expect(html).toContain(`File size: ${shown}. It stays about the same.`);
  });
});
