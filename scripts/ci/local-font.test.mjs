import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { FONTS_CONF, NO_DEJAVU, applyCiFont } from '../../apps/web/local-font/local-font.mjs';

const run = (env, { platform = 'linux', list = () => 'Inter\nDejaVu Sans,DejaVu Sans Book\n' } = {}) => {
  const warnings = [];
  applyCiFont(env, { platform, list, warn: (m) => warnings.push(m) });
  return { env, warnings };
};

test('local Linux with DejaVu Sans: the browsers get the repo fontconfig file', () => {
  const { env, warnings } = run({});
  assert.equal(env.FONTCONFIG_FILE, FONTS_CONF);
  assert.ok(existsSync(FONTS_CONF));
  assert.deepEqual(warnings, []);
});

test('CI, macOS, Windows and a FONTCONFIG_FILE already set: nothing changes', () => {
  const never = () => assert.fail('fc-list is not needed');
  for (const [env, platform] of [[{ CI: 'true' }, 'linux'], [{}, 'darwin'], [{}, 'win32'], [{ FONTCONFIG_FILE: '/mine.conf' }, 'linux']]) {
    const before = { ...env };
    assert.deepEqual(run(env, { platform, list: never }).env, before);
  }
});

test('no DejaVu Sans, or no fc-list: one warning line, also across the workers, and no change', () => {
  for (const list of [() => 'Inter\nDejaVu Sans Mono\n', () => { throw new Error('ENOENT'); }]) {
    const { env, warnings } = run({}, { list });
    assert.equal(env.FONTCONFIG_FILE, undefined);
    assert.deepEqual(warnings, [NO_DEJAVU]);
    assert.ok(!NO_DEJAVU.includes('\n'));
    assert.deepEqual(run(env, { list }).warnings, []);
  }
});

test('the Playwright config applies it, so test:local web and e2e:web both do', () => {
  const config = readFileSync(resolve(import.meta.dirname, '../../apps/web/playwright.config.ts'), 'utf8');
  assert.match(config, /^applyCiFont\(\);/m);
});

const hasDejaVu = (() => {
  try {
    return /(^|,)DejaVu Sans(,|$)/m.test(execFileSync('fc-list', [':', 'family'], { encoding: 'utf8' }));
  } catch {
    return false;
  }
})();

test('fontconfig with that file resolves system-ui and sans-serif to DejaVu Sans', { skip: process.platform !== 'linux' || !hasDejaVu }, () => {
  for (const family of ['system-ui', 'sans-serif', 'ui-sans-serif']) {
    const got = execFileSync('fc-match', ['-f', '%{family[0]}', family], { encoding: 'utf8', env: { ...process.env, FONTCONFIG_FILE: FONTS_CONF } });
    assert.equal(got, 'DejaVu Sans', family);
  }
});
