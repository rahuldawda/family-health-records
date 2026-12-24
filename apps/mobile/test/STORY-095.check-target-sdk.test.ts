// Unit: apps/mobile/scripts/check-target-sdk.ts with sample `aapt2 dump badging` text and a fake aapt2 on PATH. No Android SDK needed.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkApk, parseAllowedPermissions, parseBadging } from '../scripts/check-target-sdk.ts';

const script = resolve(import.meta.dirname, '../scripts/check-target-sdk.ts');
const badging = (target: string | null, perms: string[], extra = '') => [
  `package: name='dev.fhr.app' versionCode='1' versionName='0.1.0' compileSdkVersion='36' compileSdkVersionCodename='16'`,
  `sdkVersion:'24'`,
  target === null ? '' : `targetSdkVersion:'${target}'`,
  ...perms.map((p) => `uses-permission: name='${p}'`),
  extra,
  `application-label:'Family Health Records'`,
].filter(Boolean).join('\n');

const INVENTORY = [
  '# Data inventory', '', '## Android permissions', '',
  '- `android.permission.INTERNET`', '- `android.permission.CAMERA`', '',
  '## Something else', '', '- `android.permission.READ_SMS` is mentioned here but is not allowed', '',
].join('\n');

describe('STORY-095 AC2 manifest target (parseBadging, checkApk)', () => {
  it('STORY-095 AC2 parseBadging reads targetSdkVersion and every permission, including uses-permission-sdk-23', () => {
    const p = parseBadging(badging('36', ['android.permission.INTERNET'], `uses-permission-sdk-23: name='android.permission.CAMERA'`));
    expect(p.targetSdk).toBe(36);
    expect(p.permissions.sort()).toEqual(['android.permission.CAMERA', 'android.permission.INTERNET']);
  });

  it('STORY-095 AC2 passes when targetSdkVersion is 36 and only allowed permissions are requested', () => {
    expect(checkApk({ badging: badging('36', ['android.permission.INTERNET']), allowedPermissions: ['android.permission.INTERNET', 'android.permission.CAMERA'] })).toEqual({ ok: true, errors: [] });
  });

  it('STORY-095 AC2 fails when targetSdkVersion is 35 and says so', () => {
    const r = checkApk({ badging: badging('35', []), allowedPermissions: [] });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/targetSdkVersion.*35.*36/);
  });

  it('STORY-095 AC2 fails when targetSdkVersion is missing from the manifest', () => {
    expect(checkApk({ badging: badging(null, []), allowedPermissions: [] }).ok).toBe(false);
  });

  it('STORY-095 AC2 fails when a dependency pulls the target below 36 even if the app config says 36 (the manifest is what counts)', () => {
    expect(checkApk({ badging: badging('34', ['android.permission.INTERNET']), allowedPermissions: ['android.permission.INTERNET'] }).ok).toBe(false);
  });
});

describe('STORY-095 AC3 permissions', () => {
  it('STORY-095 AC3 fails and names a permission that is not in the data inventory', () => {
    const r = checkApk({ badging: badging('36', ['android.permission.INTERNET', 'android.permission.READ_SMS']), allowedPermissions: ['android.permission.INTERNET'] });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toContain('android.permission.READ_SMS');
    expect(r.errors.join(' ')).not.toContain('android.permission.INTERNET');
  });

  it('STORY-095 AC3 fails for READ_MEDIA_IMAGES and READ_EXTERNAL_STORAGE even if someone adds them to the allowed list (store checklist B6)', () => {
    for (const p of ['android.permission.READ_MEDIA_IMAGES', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.MANAGE_EXTERNAL_STORAGE']) {
      expect(checkApk({ badging: badging('36', [p]), allowedPermissions: [p] }).ok, p).toBe(false);
    }
  });

  it('STORY-095 AC3 parseAllowedPermissions reads only the "Android permissions" section of docs/compliance/DATA_INVENTORY.md', () => {
    expect(parseAllowedPermissions(INVENTORY).sort()).toEqual(['android.permission.CAMERA', 'android.permission.INTERNET']);
  });

  it('STORY-095 AC3 parseAllowedPermissions returns an empty list (so every permission fails) when the section is missing', () => {
    expect(parseAllowedPermissions('# Data inventory\n\n- `android.permission.INTERNET`\n')).toEqual([]);
  });
});

describe('STORY-095 AC2 CLI: node apps/mobile/scripts/check-target-sdk.ts <apk> [--inventory <md>]', () => {
  function sandbox(output: string, exit = 0) {
    const root = mkdtempSync(join(tmpdir(), 'fhr-aapt-'));
    mkdirSync(join(root, 'bin'));
    writeFileSync(join(root, 'sample.apk'), 'not a real apk');
    writeFileSync(join(root, 'inventory.md'), INVENTORY);
    writeFileSync(join(root, 'badging.txt'), output);
    writeFileSync(join(root, 'manifest.txt'), [
      'E: manifest (line=1)', '  E: application (line=2)', '    E: activity (line=3)', '      E: intent-filter (line=4)', '        E: data (line=5)',
      '          A: http://schemas.android.com/apk/res/android:scheme(0x01010027)="fhr" (Raw: "fhr")', '',
    ].join('\n'));
    writeFileSync(join(root, 'bin', 'aapt2'), `#!/usr/bin/env bash\necho "aapt2 $*" >> "${root}/calls.log"\nif [ "$2" = xmltree ]; then cat "${root}/manifest.txt"; else cat "${root}/badging.txt"; fi\nexit ${exit}\n`);
    chmodSync(join(root, 'bin', 'aapt2'), 0o755);
    const run = () => spawnSync(process.execPath, [script, join(root, 'sample.apk'), '--inventory', join(root, 'inventory.md')], {
      env: { PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH ?? ''}` } as unknown as NodeJS.ProcessEnv, encoding: 'utf8', timeout: 20_000,
    });
    return { run, root };
  }

  it('STORY-095 AC2 CLI calls "aapt2 dump badging <apk>", prints "ok" and exits 0 for a good APK', () => {
    const s = sandbox(badging('36', ['android.permission.INTERNET']));
    const r = s.run();
    expect([r.status, r.stdout.trim()]).toEqual([0, 'ok']);
    expect(readFileSync(join(s.root, 'calls.log'), 'utf8')).toContain('aapt2 dump badging');
  });

  it('STORY-095 AC2 CLI exits 1 and prints the reason on stdout when the target is 35', () => {
    const r = sandbox(badging('35', ['android.permission.INTERNET'])).run();
    expect(r.status).toBe(1);
    expect(r.stdout).toMatch(/targetSdkVersion/);
  });

  it('STORY-095 AC3 CLI exits 1 and names the extra permission', () => {
    const r = sandbox(badging('36', ['android.permission.INTERNET', 'android.permission.RECORD_AUDIO'])).run();
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('android.permission.RECORD_AUDIO');
  });

  it('STORY-095 AC2 CLI exits 1 when aapt2 itself fails (an unreadable APK is never a pass)', () => {
    expect(sandbox('', 1).run().status).toBe(1);
  });

  it('STORY-095 AC2 CLI exits 2 with a usage line when no APK path is given', () => {
    const r = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    expect(r.status).toBe(2);
    expect(r.stdout + r.stderr).toMatch(/usage/i);
  });
});
