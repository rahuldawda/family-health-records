// Self-test for scripts/ci/check-expo-pins.mjs. Run: node --test scripts/ci/check-expo-pins.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accepts, mismatches } from './check-expo-pins.mjs';

test('exact pins must match exactly (netinfo 12.0.1 vs 12.1.2)', () => {
  assert.equal(accepts('12.0.1', '12.0.1'), true);
  assert.equal(accepts('12.0.1', '12.1.2'), false);
});
test('~ accepts later patches of the same minor only', () => {
  assert.equal(accepts('~58.0.12', '58.0.12'), true);
  assert.equal(accepts('~58.0.12', '58.0.20'), true);
  assert.equal(accepts('~58.0.12', '58.0.11'), false);
  assert.equal(accepts('~58.0.12', '58.1.0'), false);
});
test('^ accepts later minors of the same major', () => {
  assert.equal(accepts('^2.3.0', '2.9.1'), true);
  assert.equal(accepts('^2.3.0', '3.0.0'), false);
  assert.equal(accepts('^2.3.0', '2.2.9'), false);
});
test('only packages Expo bundles are checked, workspace links are skipped', () => {
  const pkg = { dependencies: { '@react-native-community/netinfo': '12.1.2', 'expo-router': '58.1.9', zod: '9.9.9', '@fhr/core': 'workspace:*' } };
  const bundled = { '@react-native-community/netinfo': '12.0.1', 'expo-router': '~58.1.1' };
  const bad = mismatches(pkg, bundled);
  assert.equal(bad.length, 1);
  assert.match(bad[0], /netinfo: apps\/mobile has 12\.1\.2, the Expo SDK bundles 12\.0\.1/);
});
