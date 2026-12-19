// STORY-091 compliance review (19 Dec 2026). Three checks on the consent texts (docs/compliance/consent-texts/README.md):
// 1. every version in CONSENT_VERSIONS has its file and the hash in the version is the SHA-256 prefix of the file (every PR);
// 2. the English catalogue equals the files, byte for byte, for every entry of every shipped consent text (every PR);
// 3. RELEASE ONLY (FHR_RELEASE_GATES=1, set by the release workflow, RELEASE_GATES.md Process step 1): no placeholder remains in anything the user
//    can read. PR CI must not wait on owner data, so these two tests are skipped elsewhere, and their names say why.
// Contract: packages/core/src/consent-versions.ts exports CONSENT_VERSIONS = { privacy_notice: 'privacy-<8 hex>', family_visibility: 'family-<8 hex>' };
// "<label>-<hash>" is "<label>-" plus the first 8 hex digits of the SHA-256 of docs/compliance/consent-texts/<label>-<hash>.md. File format: entries of
// "## <catalogue key>", one line with the exact string, a blank line. The published versions are seeded into consent_text_versions only by the local
// and CI seed, never by a migration (no published version exists on the hosted project until the owner publishes one).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const versionsFile = join(root, 'packages/core/src/consent-versions.ts');
const textsDir = join(root, 'docs/compliance/consent-texts');
const localesDir = join(root, 'packages/i18n/locales/en');
const RELEASE = process.env.FHR_RELEASE_GATES === '1';
const releaseOnly = it.runIf(RELEASE);
const skippedOutsideRelease = it.skipIf(RELEASE);

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) { const p = join(dir, e); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); }
  return out;
}
const shippedVersions = (): string[] => {
  expect(existsSync(versionsFile), 'packages/core/src/consent-versions.ts must export CONSENT_VERSIONS').toBe(true);
  const src = readFileSync(versionsFile, 'utf8');
  return [...src.matchAll(/'((?:privacy|family)-[0-9a-f]{8})'|"((?:privacy|family)-[0-9a-f]{8})"/g)].map((m) => m[1] ?? m[2]!);
};

/** Entries of a consent text file: `## key` then one line holding the exact string. */
export function parseConsentText(text: string): Array<{ key: string; value: string }> {
  const lines = text.split('\n');
  const out: Array<{ key: string; value: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i]!.match(/^## (\S+)$/);
    if (m) out.push({ key: m[1]!, value: lines[i + 1] ?? '' });
  }
  return out;
}
/** Dotted flattening of a nested catalogue object. */
export function flatten(obj: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) flatten(v, prefix ? `${prefix}.${k}` : k, out);
  else if (typeof obj === 'string') out[prefix] = obj;
  return out;
}
/** Keys whose catalogue value is missing or different from the file's string. */
export function mismatches(entries: Array<{ key: string; value: string }>, catalogue: Record<string, string>): string[] {
  return entries.filter((e) => catalogue[e.key] !== e.value).map((e) => e.key);
}
const catalogue = (): Record<string, string> => {
  const all: Record<string, string> = {};
  for (const f of readdirSync(localesDir).filter((x) => x.endsWith('.json'))) Object.assign(all, flatten(JSON.parse(readFileSync(join(localesDir, f), 'utf8'))));
  return all;
};

describe('STORY-091 shipped consent text versions', () => {
  it('STORY-091 every version in CONSENT_VERSIONS is <label>-<hash>, has its file in docs/compliance/consent-texts/, and the hash is the file\'s SHA-256 prefix', () => {
    const versions = shippedVersions();
    expect(versions.length, 'one privacy_notice and one family_visibility version at least').toBeGreaterThanOrEqual(2);
    expect(existsSync(textsDir), 'docs/compliance/consent-texts/ must exist').toBe(true);
    for (const v of versions) {
      const f = join(textsDir, `${v}.md`);
      expect(existsSync(f), `${v}.md`).toBe(true);
      expect(createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 8), `${v} hash`).toBe(v.split('-')[1]);
    }
  });

  it('STORY-091 the English catalogue equals every shipped consent text file, byte for byte, key by key', () => {
    const cat = catalogue();
    for (const v of shippedVersions()) {
      const entries = parseConsentText(readFileSync(join(textsDir, `${v}.md`), 'utf8'));
      expect(entries.length, `${v}.md has entries`).toBeGreaterThan(0);
      expect(mismatches(entries, cat), `${v}.md: catalogue keys that differ from the file or are missing`).toEqual([]);
    }
  });

  it('STORY-091 self-test: a catalogue that differs by one character, or lacks a key, is reported', () => {
    const entries = parseConsentText('## a.b\nHello {{count}} world.\n\n## a.c\nSecond line.\n');
    expect(entries).toEqual([{ key: 'a.b', value: 'Hello {{count}} world.' }, { key: 'a.c', value: 'Second line.' }]);
    expect(mismatches(entries, { 'a.b': 'Hello {{count}} world.', 'a.c': 'Second line.' })).toEqual([]);
    expect(mismatches(entries, { 'a.b': 'Hello {{count}} world!', 'a.c': 'Second line.' })).toEqual(['a.b']);
    expect(mismatches(entries, { 'a.b': 'Hello {{count}} world.' })).toEqual(['a.c']);
    expect(mismatches(entries, { 'a.b': 'Hello {{count}} world. ', 'a.c': 'Second line.' })).toEqual(['a.b']);
    expect(flatten({ a: { b: 'x', c: { d: 'y' } } })).toEqual({ 'a.b': 'x', 'a.c.d': 'y' });
  });
});

/** Promises in the shipped consent texts that need a feature: download (STORY-087) and deletion (STORY-088). Pure, so it can be self-tested. */
export const PROMISE_KEYS = ['consent.family.withdraw', 'policy.choices.c1', 'policy.choices.c3'] as const;
/** Keys that exist only to describe account deletion ("change your mind for 7 days", "the app shows you the date"): present means promised. */
export const DELETION_KEYS = ['deleteAccount.body', 'deleteAccount.told'] as const;
export function unmetPromises(cat: Record<string, string>, done: ReadonlySet<string>): string[] {
  const unmet: string[] = [];
  const text = PROMISE_KEYS.map((k) => cat[k] ?? '').join('\n');
  if (/download|save a copy|copy of (your|everything)/i.test(text) && !done.has('STORY-087')) unmet.push('STORY-087 (data download) is promised by the shipped texts but not marked done');
  const deletionDescribed = DELETION_KEYS.some((k) => (cat[k] ?? '').trim() !== '');
  if ((/delet|remove (your|my)/i.test(text) || deletionDescribed) && !done.has('STORY-088')) unmet.push('STORY-088 (account deletion) is promised by the shipped texts but not marked done');
  return unmet;
}
/** Marker in docs/STATUS.md: a line `- STORY-087: done ...` (optionally with the PR link or test evidence after it). */
export const doneStories = (status: string): Set<string> => new Set([...status.matchAll(/^- (STORY-\d+): done\b/gm)].map((m) => m[1]!));

describe('STORY-091 release gate: no placeholder in any text the user can read (only with FHR_RELEASE_GATES=1)', () => {
  skippedOutsideRelease('STORY-091 [release only: set FHR_RELEASE_GATES=1] placeholder gates are skipped here so PR CI does not wait on owner data', () => {});

  releaseOnly('STORY-091 [release only] no "[OPEN" or "owner to fill in" in the catalogue, the shipped consent texts or the public pages', () => {
    const files = [...walk(join(root, 'packages/i18n/locales')), ...walk(textsDir), ...walk(join(root, 'apps/web/public'))].filter((f) => /\.(json|md|html|txt)$/.test(f));
    const hits = files.filter((f) => /\[OPEN|owner to fill in/i.test(readFileSync(f, 'utf8'))).map((f) => f.slice(root.length + 1));
    expect(hits).toEqual([]);
  });

  releaseOnly('STORY-091 [release only] the privacy text names where the storage companies are (CONSENT.md C4 and 9 item 4), not a placeholder', () => {
    const cat = Object.values(catalogue()).join('\n');
    expect(cat, 'the privacy text must say where the storage companies are').toMatch(/region|India|Mumbai/i);
    expect(cat).not.toMatch(/outside India:\s*\[/i);
  });
});

describe('STORY-091 release gate: the consent texts do not promise what is not built (only with FHR_RELEASE_GATES=1)', () => {
  it('STORY-091 self-test: the promise check needs STORY-087 for a download promise and STORY-088 for a deletion promise, and reads the STATUS.md marker', () => {
    const cat = { 'consent.family.withdraw': 'You can delete your account in the app.', 'policy.choices.c1': 'You can download everything we keep about you.', 'policy.choices.c3': 'Withdraw consent.' };
    expect(unmetPromises(cat, new Set())).toHaveLength(2);
    expect(unmetPromises(cat, new Set(['STORY-087']))).toHaveLength(1);
    expect(unmetPromises(cat, new Set(['STORY-087', 'STORY-088']))).toEqual([]);
    expect(unmetPromises({ 'policy.choices.c1': 'Ask the owner.' }, new Set())).toEqual([]);
    expect(unmetPromises({}, new Set())).toEqual([]);
    // the deletion texts themselves (7-day change of mind, the date shown at request time) are promises of STORY-088 even without the choices keys
    expect(unmetPromises({ 'deleteAccount.body': 'You can change your mind for 7 days.' }, new Set())).toHaveLength(1);
    expect(unmetPromises({ 'deleteAccount.told': 'The app shows you the date.' }, new Set())).toHaveLength(1);
    expect(unmetPromises({ 'deleteAccount.body': 'You can change your mind for 7 days.' }, new Set(['STORY-088']))).toEqual([]);
    expect(unmetPromises({ 'deleteAccount.body': '  ' }, new Set())).toEqual([]);
    expect(doneStories('# Status\n- STORY-087: done (PR #12)\n- STORY-088: in progress\n  - STORY-089: done\n')).toEqual(new Set(['STORY-087']));
  });

  releaseOnly('STORY-091 [release only] STORY-087 and STORY-088 are marked done in docs/STATUS.md (line "- STORY-0xx: done"), or the shipped texts no longer promise download or deletion', () => {
    const status = readFileSync(join(root, 'docs/STATUS.md'), 'utf8');
    expect(unmetPromises(catalogue(), doneStories(status))).toEqual([]);
  });
});
