// The development launcher and menu stay out of a release build unless a configureInRelease switch is set (expo-dev-launcher and expo-dev-menu android/build.gradle). With one on, their code would ship without
// their debug manifest, so check:apk could stay green (security report on expo-dev-client): no tracked file that configures a build may name the switch.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = join(import.meta.dirname, '..', '..');
const SWITCH = /configureInRelease/i;
const builds = (f) => !/^docs\/|\.md$|\.test\.[a-z]+$/.test(f) && /\.(ya?ml|properties|gradle|kts|json|[cm]?[jt]sx?|sh)$|(^|\/)\.env/.test(f);

test('no configureInRelease switch is set anywhere a build reads', () => {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter((f) => f && builds(f));
  for (const must of ['.github/workflows/ci.yml', '.github/workflows/release.yml', 'apps/mobile/app.config.ts', 'apps/mobile/package.json']) assert.ok(files.includes(must), must);
  assert.deepEqual(files.filter((f) => SWITCH.test(readFileSync(join(root, f), 'utf8'))), []);
});
