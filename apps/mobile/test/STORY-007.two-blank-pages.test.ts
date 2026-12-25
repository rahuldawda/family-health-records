// STORY-007 AC7 (OD-041): the report of fixtures/page-removal with TWO blank pages, through the phone's own upload path: the real Android engines (grouping and the SR-40 strip that writes the stored bytes), the real
// ports and the upload job. Only the native PDFium service is a stand-in: it answers with PDF.js's text, one box per character. So the counts and the sizes line of the check screen are those the phone shows.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { prepareUpload } from '@fhr/core';
import { createAndroidEngines } from '../modules/fhr-pdf/index.ts';
import { phoneUpload, type PhoneDeps } from '../src/upload/ports.ts';
import { sizePair } from '../src/upload/sizes.ts';
import { pagesOf } from '../../../packages/core/test/golden/removal-harness.ts';

const DIR = join(import.meta.dirname, '../../../fixtures/page-removal/pr01-two-blank-pages-digital');
const PDF = new Uint8Array(readFileSync(join(DIR, 'report.pdf')));
const EXPECTED = JSON.parse(readFileSync(join(DIR, 'expected.json'), 'utf8')) as { pages: { page: number; kind: string }[]; expected_removed_pages: number[] };

async function phone() {
  const files = new Map<string, Uint8Array>(); let n = 0; const stored: Uint8Array[] = [];
  const engines = createAndroidEngines({
    service: {
      async inspect(path) {
        const pages = await pagesOf(files.get(path)!);
        return { pageCount: pages.length, pages: pages.map(({ text: t }) => ({ page: t.page, width: t.width, height: t.height, chars: t.items.flatMap((i) => {
          const chars = [...i.text]; const w = i.w / chars.length; const bottom = t.height - i.y - i.h;
          return [...chars.map((c, k) => ({ c, left: i.x + k * w, right: i.x + (k + 1) * w, bottom, top: bottom + i.h })), { c: '\n', left: 0, right: 0, bottom: 0, top: 0 }];
        }) })) };
      },
      stop: async () => {},
    },
    readFile: async (path) => files.get(path)!,
    writeTemp: async (bytes) => { const path = `/tmp/engine-${++n}`; files.set(path, bytes); return { path, remove: async () => {} }; },
    digest: async () => 'ab',
  });
  const d: PhoneDeps = {
    api: {} as never, token: async () => 't',
    engines: { prepare: async (p, o) => { const r = await engines.prepare(p, o); if (r.ok) stored.push(r.bytes); return r; }, positioned: (p) => engines.positioned(p) },
    writeTemp: async (bytes) => { const path = `/tmp/engine-${++n}`; files.set(path, bytes); return { path, remove: async () => {} }; },
    digest: async () => 'ab', put: async () => true,
  };
  return { ports: phoneUpload(d).ports, stored };
}

describe('STORY-007 AC7 two blank pages on the phone', () => {
  it('STORY-007 AC7 the fixture marks exactly its two blank pages for removal, and keeps the graph-only and summary-only pages (OD-041)', () => {
    expect(EXPECTED.pages.map((p) => p.kind)).toEqual(['values', 'blank', 'graph', 'summary', 'blank']);
    expect(EXPECTED.expected_removed_pages).toEqual([2, 5]);
  });

  it('STORY-007 AC7 the check screen is given 2 removed and 3 kept, and two sizes that read differently', async () => {
    const { ports } = await phone();
    const p = await prepareUpload({ file: { type: 'application/pdf', size: PDF.length, read: async () => PDF }, profileId: 'p', docType: 'lab_report', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false }, ports);
    expect(p.ok).toBe(true); if (!p.ok) return;
    expect(p.preview).toMatchObject({ kind: 'made_smaller', removedPages: 2, keptPages: 3 });
    const [before, after] = sizePair(p.preview.beforeBytes, p.preview.afterBytes);
    expect([before, after]).toEqual([{ unit: 'kb', n: '6' }, { unit: 'kb', n: '5' }]); // the flow asserts "Made smaller: 6 KB to 5 KB."
  }, 60_000);
});
