// The Supabase CLI has one version, set in four places (docs/CI.md, "Expo-pinned packages"). When they differ, CI tests one version and the deploy runs another. Run: node --test scripts/ci/supabase-cli-version.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const one = (path, pattern) => {
  const found = [...read(path).matchAll(pattern)].map((m) => m[1]);
  assert.equal(found.length, 1, `${path}: expected the CLI version exactly once, found ${found.length}`);
  return found[0];
};

test('CI, the fast Android loop, the deploy and the backend package use the same exact Supabase CLI', () => {
  const versions = {
    'ci.yml': one('.github/workflows/ci.yml', /^ {2}SUPABASE_CLI_VERSION: "([^"]+)"$/gm),
    'android-flows.yml': one('.github/workflows/android-flows.yml', /^ {2}SUPABASE_CLI_VERSION: "([^"]+)"$/gm),
    'deploy-backend.yml': one('.github/workflows/deploy-backend.yml', /uses: supabase\/setup-cli@[^\n]*\n\s+with:\n\s+version: (\S+)$/gm),
    'backend/supabase/package.json': JSON.parse(read('backend/supabase/package.json')).devDependencies?.supabase ?? JSON.parse(read('backend/supabase/package.json')).dependencies?.supabase,
  };
  assert.match(versions['ci.yml'], /^\d+\.\d+\.\d+$/);
  assert.deepEqual([...new Set(Object.values(versions))], [versions['ci.yml']], JSON.stringify(versions));
});
