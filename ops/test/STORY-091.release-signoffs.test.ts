// STORY-091 (security review of PR #119, M1): no release and no production web deploy while a shipped consent text has no compliance sign-off.
// RELEASE ONLY (FHR_RELEASE_GATES=1, as in STORY-091.release-texts.test.ts): a pull request does not wait on the compliance review.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type ConsentKind, missingSignoffs, SIGNOFF_FILE } from '../../backend/supabase/scripts/consent-texts-lib.ts';
import { CONSENT_VERSIONS } from '../../packages/core/src/consent-versions.ts';

const root = resolve(import.meta.dirname, '../..');
const releaseOnly = it.runIf(process.env.FHR_RELEASE_GATES === '1');
const shipped = Object.entries(CONSENT_VERSIONS).map(([kind, version]) => ({ kind: kind as ConsentKind, version, problems: [] }));

describe('STORY-091 release gate: every shipped consent text is signed off', () => {
  it('STORY-091 self-test: each version in CONSENT_VERSIONS needs its own line', () => {
    const lines = shipped.map((c) => `signed-off ${c.version} compliance-reviewer 2026-12-23`);
    expect(missingSignoffs(shipped, lines.join('\n'))).toEqual([]);
    for (let i = 0; i < shipped.length; i++) {
      expect(missingSignoffs(shipped, lines.filter((_, n) => n !== i).join('\n')).map((m) => m.version)).toEqual([shipped[i]!.version]);
    }
  });

  releaseOnly('STORY-091 [release only] every version in CONSENT_VERSIONS has a sign-off line in consent-signoffs.txt', () => {
    expect(missingSignoffs(shipped, readFileSync(resolve(root, SIGNOFF_FILE), 'utf8'))).toEqual([]);
  });
});
