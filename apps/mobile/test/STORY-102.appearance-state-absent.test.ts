// STORY-102 AC15, ruling 14: the state element the cold-start flow reads must not exist in a release build. The release scan (release.yml) is what proves it,
// so its marker list has to name the id, the way it names the other test-only switches. Contract: the test id is "appearance-state".
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanFolders } from '../../../scripts/ci/check-no-standin-in-artefacts.ts';

describe('STORY-102 the test-only state element', () => {
  it.each(['utf8', 'utf16le'] as const)('STORY-102 AC15 a build that carries "appearance-state" (%s) fails the release scan', (encoding) => {
    const dir = mkdtempSync(join(tmpdir(), 'fhr-scan-'));
    try {
      writeFileSync(join(dir, 'index.android.bundle'), Buffer.from('x appearance-state x', encoding));
      expect(scanFolders([dir]).map((f) => f.marker)).toContain('appearance-state');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
