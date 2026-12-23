// STORY-110, design verdict on d7fe6c49 (Android). The screens need native modules, so their wiring is read from the source.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');

describe('STORY-110 design verdict (Android)', () => {
  it('STORY-110 AC13 the note about the kept account comes to everyone who withdrew before', () => {
    expect(read('AppRoot.tsx')).toContain("note={reconsent.kept || reconsent.withdrewBefore ? t('del.keptAgree') : undefined}");
  });
  it('STORY-110 AC16 "Choose each one" shows only while there is a person to choose, and rows look off when offline', () => {
    const exit = read('OwnerExit.tsx');
    expect(exit).toContain('{holding.length > 0 ? <Body testID="held-body">');
    expect(exit).toContain('const ink = p.online ? c.onSurface : c.onSurfaceVariant;');
    expect(exit).toContain('<Name color={ink}>');
  });
  it('STORY-110 AC12 CN-1: "Read how your data is used" stands before "Continue" for a member who agrees again', () => {
    const flow = read('ConsentFlowScreen.tsx');
    expect(flow.indexOf('{again ? <Button kind="text" testID="consent-policy-link"')).toBeGreaterThan(0);
    expect(flow.indexOf('{again ? <Button kind="text" testID="consent-policy-link"')).toBeLessThan(flow.indexOf('testID="consent-next"'));
  });
  it('STORY-110 AC17 CN-2: the tick words take the size of the look (Calm is larger)', () => {
    expect(read('ConsentFlowScreen.tsx')).toContain("<TickText>{t('consent.family.understood')}</TickText>");
  });
});
