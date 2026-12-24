// check:apk, link schemes and development-client components (security DC1). The manifest text below is MADE UP in the shape of `aapt2 dump xmltree` (no Android SDK here): the real APK check is the CI run.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../app.config.ts';
import { selfTestIntentFilter } from '../plugins/with-engines-selftest-link.ts';
import { e2eIntentFilters } from '../plugins/with-e2e-network.ts';
import { checkComponents, E2E_ONLY_SCHEMES, RELEASE_SCHEMES } from '../scripts/check-target-sdk.ts';

const A = 'http://schemas.android.com/apk/res/android:';
const str = (key: string, id: string, v: string) => `A: ${A}${key}(${id})="${v}" (Raw: "${v}")`;
const name = (v: string) => str('name', '0x01010003', v);
type Node = [string, string[], Node[]];
const el = (tag: string, attrs: string[] = [], ...kids: Node[]): Node => [tag, attrs, kids];
const print = ([tag, attrs, kids]: Node, pad: string): string[] => [`${pad}E: ${tag} (line=1)`, ...attrs.map((a) => `${pad}  ${a}`), ...kids.flatMap((k) => print(k, `${pad}  `))];
const filter = (...schemes: string[]) => el('intent-filter', [], el('action', [name('android.intent.action.VIEW')]), ...schemes.map((s) => el('data', [str('scheme', '0x01010027', s)])));
const manifest = (...components: Node[]) => [`N: android=${A.slice(0, -1)} (line=1)`, ...print(el('manifest', ['A: package="dev.fhr.app" (Raw: "dev.fhr.app")'],
  el('queries', [], el('intent', [], el('action', [name('android.intent.action.DIAL')]), el('data', [str('scheme', '0x01010027', 'tel')]))),
  el('application', [`A: ${A}allowBackup(0x01010280)=false`], ...components)), '  ')].join('\n');
const main = (...schemes: string[]) => el('activity', [name('dev.fhr.app.MainActivity'), `A: ${A}exported(0x01010010)=true`], filter(...schemes));

describe('STORY-095 check:apk link schemes and development components', () => {
  it('STORY-095 passes our schemes, and a scheme that stands only under queries does not count', () => {
    expect(checkComponents(manifest(main('fhr', 'https')))).toEqual({ ok: true, errors: [] });
  });

  it('STORY-095 fails on the generated development scheme, in any component and in both builds', () => {
    for (const e2e of [false, true]) {
      expect(checkComponents(manifest(main('fhr', 'exp+family-health-records')), { e2e }).errors.join()).toContain('"exp+family-health-records"');
    }
    expect(checkComponents(manifest(main('fhr'), el('activity', [name('x.Other')], filter('other-app')))).errors.join()).toContain('"other-app"');
  });

  it('STORY-095 allows the test schemes in the test build only', () => {
    const tree = manifest(main('fhr', 'http', 'fhr-e2e'));
    expect(checkComponents(tree, { e2e: true }).ok).toBe(true);
    expect(checkComponents(tree).errors).toHaveLength(2);
  });

  it('STORY-095 fails on a launcher or menu component of any kind', () => {
    const cases = [['activity', 'expo.modules.devlauncher.compose.AuthActivity'], ['service', 'expo.modules.devmenu.Any'], ['provider', 'expo.modules.devlauncher.P'], ['receiver', 'expo.modules.devmenu.R']] as const;
    for (const [tag, cls] of cases) expect(checkComponents(manifest(main('fhr'), el(tag, [name(cls)]))).errors.join()).toContain(cls);
  });

  it('STORY-095 fails when there is no scheme, the manifest is not one, or a scheme cannot be read', () => {
    expect(checkComponents(manifest(el('activity', [name('dev.fhr.app.MainActivity')]))).errors.join()).toContain('no intent-filter scheme fhr');
    // our own scheme must be among them: https alone does not show that the schemes were read
    expect(checkComponents(manifest(main('https'))).errors.join()).toContain('no intent-filter scheme fhr');
    for (const junk of ['', "package: name='dev.fhr.app'", 'E: manifest (line=1)']) expect(checkComponents(junk).errors.join()).toContain('could not be read');
    const ref = manifest(main('fhr')).replace('="fhr" (Raw: "fhr")', '=@0x7f130001');
    expect(checkComponents(ref).errors.join()).toContain('cannot be read');
  });

  it('STORY-095 reads a scheme or a component name written without namespace or name, and refuses what it cannot read', () => {
    const other = '="other" (Raw: "other")';
    for (const attr of [`A: scheme(0x01010027)${other}`, `A: ${A}(0x01010027)${other}`, `A: (<unknown>)(0x01010027)${other}`, 'A: scheme(0x01010027)="fhr\\"exp" (Raw: "fhr\\"exp")']) {
      const tree = manifest(main('fhr'), el('activity', [name('x.Other')], el('intent-filter', [], el('data', [attr]))));
      expect(checkComponents(tree).ok, attr).toBe(false);
    }
    for (const attr of ['A: name(0x01010003)=@0x7f130001', 'A: (0x01010003)="expo.modules.devmenu.R" (Raw: "expo.modules.devmenu.R")']) {
      expect(checkComponents(manifest(main('fhr'), el('receiver', [attr]))).ok, attr).toBe(false);
    }
  });

  it('STORY-095 the allowed lists are the schemes of the config and of the E2E plugins', () => {
    expect(RELEASE_SCHEMES).toContain(config.scheme);
    const added = [...e2eIntentFilters(), selfTestIntentFilter()].flatMap((f) => f.data.map((d) => (d.$ as Record<string, string>)['android:scheme']));
    expect([...new Set(added)].sort()).toEqual([...E2E_ONLY_SCHEMES].sort());
  });

  it('STORY-095 the config tells the development client to add no scheme of its own', () => {
    expect(config.plugins).toContainEqual(['expo-dev-client', { addGeneratedScheme: false }]);
  });

  it('STORY-095 the command fails an APK with the development scheme and passes one without', () => {
    const root = mkdtempSync(join(tmpdir(), 'fhr-scheme-'));
    mkdirSync(join(root, 'bin'));
    writeFileSync(join(root, 'inventory.md'), '## Android permissions\n');
    writeFileSync(join(root, 'bin', 'aapt2'), `#!/usr/bin/env bash\nif [ "$2" = badging ]; then echo "targetSdkVersion:'36'"; else cat "${root}/tree.txt"; fi\n`);
    chmodSync(join(root, 'bin', 'aapt2'), 0o755);
    const run = (tree: string) => {
      writeFileSync(join(root, 'tree.txt'), tree);
      const r = spawnSync(process.execPath, [resolve(import.meta.dirname, '../scripts/check-target-sdk.ts'), 'x.apk', '--inventory', join(root, 'inventory.md')], {
        env: { PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH ?? ''}` } as unknown as NodeJS.ProcessEnv, encoding: 'utf8', timeout: 20_000,
      });
      return [r.status, r.stdout.trim()];
    };
    expect(run(manifest(main('fhr')))).toEqual([0, 'ok']);
    expect(run(manifest(main('fhr', 'exp+family-health-records')))[0]).toBe(1);
  });
});
