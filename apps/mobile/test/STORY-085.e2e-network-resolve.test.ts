// STORY-085: check:apk --e2e-network-config finds the test network config through the manifest reference, not by its source path
// (release builds shorten resource paths). The aapt2 output formats are UNVERIFIED against build-tools 36; the parser is tolerant.
import { describe, expect, it } from 'vitest';
import { nscDiagnostics, parseResourceDump, resolveNscFiles } from '../scripts/check-target-sdk.ts';

describe('STORY-085 the test config is found through the manifest reference, not by its source path', () => {
  const manifest = 'N: android=http://schemas.android.com/apk/res/android\n  E: manifest\n    E: application\n      A: http://schemas.android.com/apk/res/android:networkSecurityConfig(0x01010527)=@0x7f150001';
  const dump = (name: string, path: string, otherId = '0x7f150009') => [
    'Package name=dev.fhr.app id=7f',
    '  type xml id=15 entryCount=2',
    `    resource 0x7f150001 ${name}`,
    `      () (file) ${path} type=XML`,
    `    resource ${otherId} xml/locales_config`,
    '      () (file) res/xml/locales_config.xml type=XML',
  ].join('\n');
  it('STORY-085 parses entries with their files', () => {
    expect(parseResourceDump(dump('xml/a_b', 'res/9x.xml'))).toEqual([
      { id: '0x7f150001', name: 'xml/a_b', paths: ['res/9x.xml'] },
      { id: '0x7f150009', name: 'xml/locales_config', paths: ['res/xml/locales_config.xml'] },
    ]);
  });
  it('STORY-085 resolves a shortened path by id when the name is collapsed', () => {
    expect(resolveNscFiles(manifest, dump('xml/$xml_1', 'res/9x.xml'))).toEqual({ paths: ['res/9x.xml'], errors: [] });
  });
  it('STORY-085 resolves the source path when nothing was shortened', () => {
    const r = resolveNscFiles(manifest, dump('xml/fhr_e2e_network_security_config', 'res/xml/fhr_e2e_network_security_config.xml'));
    expect(r).toEqual({ paths: ['res/xml/fhr_e2e_network_security_config.xml'], errors: [] });
  });
  it('STORY-085 fails when the test resource exists by name under another id than the manifest references', () => {
    const d = `${dump('xml/other', 'res/o.xml')}\n    resource 0x7f15000a xml/fhr_e2e_network_security_config\n      () (file) res/z.xml type=XML`;
    expect(resolveNscFiles(manifest, d).errors.join(' ')).toContain('not at xml/fhr_e2e_network_security_config');
  });
  it('STORY-085 fails when the reference is not in the resource table or has no file, and names the reference form @xml/name too', () => {
    expect(resolveNscFiles(manifest, 'nothing here').errors).toHaveLength(1);
    expect(resolveNscFiles(manifest, 'resource 0x7f150001 xml/q\n').errors.join(' ')).toContain('no file path');
    const byName = manifest.replace('@0x7f150001', '@xml/fhr_e2e_network_security_config');
    expect(resolveNscFiles(byName, dump('xml/fhr_e2e_network_security_config', 'res/k.xml')).paths).toEqual(['res/k.xml']);
  });
  it('STORY-085 the failure diagnostics show the reference line and xml resources only', () => {
    const d = nscDiagnostics(manifest, `${dump('xml/x', 'res/x.xml')}\n    resource 0x7f010001 string/app_name\n      () hello secret`);
    const t = d.join('\n');
    expect(t).toContain('networkSecurityConfig');
    expect(t).toContain('xml/x');
    expect(t).not.toContain('app_name');
    expect(t).not.toContain('secret');
  });
});
