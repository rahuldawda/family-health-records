// STORY-100, security LA1: the phone's token is '' for a moment when it expired and could not be refreshed. About you must not send it: the server's 401 would read as "the account is gone".
// AppRoot cannot be run without a phone, so this reads its `saveAbout`; what saveAboutReadBack does with no token is STORY-051.read-back in core.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
const saveAbout = source.slice(source.indexOf('async function saveAbout('), source.indexOf('// Boot:', source.indexOf('async function saveAbout(')));

describe('STORY-100 About you with no token', () => {
  it('STORY-100 sends only with a token, and no token counts as offline', () => {
    expect(saveAbout).toContain('const token = await accessToken();');
    expect(saveAbout).toContain("token ? await saveAboutReadBack(familyApi, token, v) : { ok: false as const, status: 0, code: 'offline' as const }");
    expect(saveAbout).not.toContain('saveAboutReadBack(familyApi, await accessToken()');
  });
});
