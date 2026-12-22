// STORY-090 AC1/AC2 (S5-B5): the words the step and About show are the words of the published text version. If a catalogue string changes without a new file and version,
// the version no longer describes what is shown (docs/compliance/consent-texts/README.md).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONSENT_VERSIONS } from '../src/consent-versions.ts';

const root = new URL('../../../', import.meta.url);
const file = readFileSync(new URL(`docs/compliance/consent-texts/${CONSENT_VERSIONS.disclaimer}.md`, root), 'utf8');
const entries = new Map<string, string>();
for (const m of file.matchAll(/^## (\S+)\n(.*)\n/gm)) entries.set(m[1]!, m[2]!);
const consent = JSON.parse(readFileSync(new URL('packages/i18n/locales/en/consent.json', root), 'utf8')) as { consent: { read: Record<string, string> } };

describe('STORY-090 the shown text is the published text', () => {
  it.each(['title', 'body', 'bold', 'cta'])('STORY-090 consent.read.%s equals the published file, character for character', (k) => {
    expect(consent.consent.read[k]).toBe(entries.get(`consent.read.${k}`));
  });
  it('STORY-090 the file has exactly those four entries', () => expect([...entries.keys()].sort()).toEqual(['consent.read.body', 'consent.read.bold', 'consent.read.cta', 'consent.read.title']));
  it('STORY-090 the version is the label and the first 8 hex digits of the file\'s SHA-256', () => {
    expect(CONSENT_VERSIONS.disclaimer).toBe(`disclaimer-${createHash('sha256').update(file).digest('hex').slice(0, 8)}`);
  });
});
