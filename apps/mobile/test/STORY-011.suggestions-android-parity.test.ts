// STORY-008 and STORY-011 (S5-A8): the suggested type, date, patient name, lab, doctor and person from the Android text route (PDFium characters -> groupPdfiumChars -> pageTextsOf) must be EQUAL to
// what the web route (PDF.js) gives, on every digital fixture. Same character dump as the S5-A7 golden (synthetic fixtures only; read, never changed). Failure messages hold fixture ids and field names only.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { pageTextsOf, suggestDocumentType, suggestForUpload, suggestMetadata } from '@fhr/core';
import { groupPdfiumChars } from '../modules/fhr-pdf/index.ts';
import { digitalFixtures, textLayer } from '../../../packages/core/test/golden/harness.ts';

type Dump = Record<string, { page: number; width: number; height: number; chars: [string, number, number, number, number][] }[]>;
const readDump = (name: string) => JSON.parse(gunzipSync(readFileSync(join(import.meta.dirname, 'data', name))).toString('utf8')) as Dump;
const dump: Dump = { ...readDump('pdfium-chars-reports.json.gz'), ...readDump('pdfium-chars-fx37-fx38.json.gz') };
const androidPages = (id: string) => dump[id]!.map((p) => { const height = Math.round(p.height); return { page: p.page, width: Math.round(p.width), height, items: groupPdfiumChars(p.chars.map(([c, left, right, bottom, top]) => ({ c, left, right, bottom, top })), height) }; });
const PROFILES = [{ id: 'p-a', name: 'Test Patient A' }, { id: 'p-b', name: 'Test Patient B' }];
const TODAY = '2026-12-22';

describe('STORY-011 STORY-008 the Android text route gives the web suggestions', () => {
  const fixtures = digitalFixtures().filter((f) => dump[f.id] !== undefined);
  it('STORY-011 the dump has the digital fixtures', () => { expect(fixtures.length).toBeGreaterThanOrEqual(33); });
  it('STORY-008 STORY-011 type, date, patient, lab, doctor and person are equal on both routes for every fixture', async () => {
    const bad: string[] = [];
    for (const fx of fixtures) {
      const web = pageTextsOf(await textLayer(fx)); const android = pageTextsOf(androidPages(fx.id));
      const w = { type: suggestDocumentType(web.join('\n')), m: suggestMetadata(web, PROFILES, undefined, TODAY) };
      const a = { type: suggestDocumentType(android.join('\n')), m: suggestMetadata(android, PROFILES, undefined, TODAY) };
      for (const k of ['date', 'patientName', 'lab', 'doctor', 'personId', 'personUnique'] as const) if (w.m[k] !== a.m[k]) bad.push(`${fx.id}: ${k} differs`);
      if (w.type.type !== a.type.type || w.type.suggested !== a.type.suggested) bad.push(`${fx.id}: type differs`);
    }
    expect(bad).toEqual([]);
  }, 60_000);
  it('STORY-011 suggestForUpload on the Android items gives the expected fields of fx01, fx38 (three dates) and fx28', () => {
    for (const [prefix, date, person, type] of [['fx01', '2026-03-14', 'p-a', 'lab_report'], ['fx38', '2026-07-08', 'p-a', 'lab_report'], ['fx28', '2026-04-05', 'p-b', 'vaccination']] as const) {
      const fx = fixtures.find((f) => f.id.startsWith(prefix))!;
      const s = suggestForUpload(androidPages(fx.id), PROFILES, undefined, TODAY);
      expect(s.metadata.date).toBe(date); expect(s.metadata.personId).toBe(person); expect(s.type).toEqual({ type, suggested: true });
    }
  });
});
