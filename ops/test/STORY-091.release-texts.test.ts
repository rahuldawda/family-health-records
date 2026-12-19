// STORY-091 compliance review (19 Dec 2026): (1) every consent text version the app ships has its exact text in docs/compliance/consent-texts/ so
// "what did they see" can be answered later (CONSENT.md section 6), and the hash in the version is the hash of that file; (2) no shipped text still
// carries a placeholder. The second test is the release gate: it fails while any `[OPEN` or "owner to fill in" placeholder remains in anything the user can read.
// Contract: packages/core/src/consent-versions.ts exports CONSENT_VERSIONS = { privacy_notice: '<label>-<8 hex>', family_visibility: '<label>-<8 hex>' },
// and <label>-<hash> is "<label>-" + the first 8 hex digits of the SHA-256 of docs/compliance/consent-texts/<label>-<hash>.md.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const versionsFile = join(root, 'packages/core/src/consent-versions.ts');
const textsDir = join(root, 'docs/compliance/consent-texts');

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const e of readdirSync(dir)) { const p = join(dir, e); if (statSync(p).isDirectory()) walk(p, out); else out.push(p); }
  return out;
}

describe('STORY-091 shipped consent text versions', () => {
  it('STORY-091 every version in CONSENT_VERSIONS is <label>-<hash>, has its file in docs/compliance/consent-texts/, and the hash is the file\'s SHA-256 prefix', () => {
    expect(existsSync(versionsFile), 'packages/core/src/consent-versions.ts must export CONSENT_VERSIONS').toBe(true);
    const src = readFileSync(versionsFile, 'utf8');
    const versions = [...src.matchAll(/'((?:privacy|family)-[0-9a-f]{8})'|"((?:privacy|family)-[0-9a-f]{8})"/g)].map((m) => m[1] ?? m[2]!);
    expect(versions.length, 'one privacy_notice and one family_visibility version at least').toBeGreaterThanOrEqual(2);
    expect(existsSync(textsDir), 'docs/compliance/consent-texts/ must exist').toBe(true);
    for (const v of versions) {
      const f = join(textsDir, `${v}.md`);
      expect(existsSync(f), `${v}.md`).toBe(true);
      expect(createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 8), `${v} hash`).toBe(v.split('-')[1]);
    }
  });
});

describe('STORY-091 release gate: no placeholder in any text the user can read', () => {
  it('STORY-091 no "[OPEN" or "owner to fill in" in the catalogue, the shipped consent texts or the public pages', () => {
    const files = [
      ...walk(join(root, 'packages/i18n/locales')),
      ...walk(textsDir),
      ...walk(join(root, 'apps/web/public')),
    ].filter((f) => /\.(json|md|html|txt)$/.test(f));
    const hits = files.filter((f) => /\[OPEN|owner to fill in/i.test(readFileSync(f, 'utf8'))).map((f) => f.slice(root.length + 1));
    expect(hits).toEqual([]);
  });

  it('STORY-091 the privacy text names where the storage companies are (CONSENT.md C4 and 9 item 4), not a placeholder', () => {
    const cat = walk(join(root, 'packages/i18n/locales/en')).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(cat, 'the privacy text must say where the storage companies are (CONSENT.md 9, item 4)').toMatch(/region|India|Mumbai/i);
    expect(cat).not.toMatch(/outside India:\s*\[/i);
  });
});
