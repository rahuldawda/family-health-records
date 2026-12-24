// STORY-105 AC1, AC3 (web): Settings and More are grouped rows; each role sees exactly the rows it saw before (lists recorded from main 6905dba1).
import { describe, expect, it } from 'vitest';
import { MoreScreen } from '../src/MoreScreen.tsx';
import { SettingsScreen } from '../src/SettingsScreen.tsx';
import { all, byId } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const noop = () => {};
/** The test ids inside grouped lists, in order (the ids of the second line of a row are not rows). */
const rowsIn = (html: string) => all(html, (e) => (e.attrs['class'] ?? '').split(' ').includes('rows'))
  .flatMap((g) => all(g, (e) => (e.tag === 'a' || e.tag === 'button') && 'data-testid' in e.attrs).map((e) => e.attrs['data-testid']!));

describe('STORY-105 Settings and More', () => {
  // showLeave is true for Caregiver, Member and Viewer, false for the Owner (who transfers first)
  it.each([['owner', false, ['settings-look', 'settings-your-privacy', 'settings-about', 'signout-button']], ['caregiver, member or viewer', true, ['settings-look', 'settings-your-privacy', 'settings-leave', 'settings-about', 'signout-button']]] as const)(
    'STORY-105 AC1 AC3 %s: the same rows in the same order, in one group', (_role, showLeave, want) => {
      const html = render(<SettingsScreen uiMode="calm" showLeave={showLeave} onSignOut={noop} />);
      expect(rowsIn(html)).toEqual([...want]);
      // a chevron on each row that opens a page ("Sign out" opens none), hidden from screen readers
      expect(all(html, (e) => (e.attrs['class'] ?? '').split(' ').includes('row-chevron') && e.attrs['aria-hidden'] === 'true')).toHaveLength(want.length - 1);
    });
  it('STORY-105 AC1 STORY-120 AC2 "Sign out" is there once, a button the keyboard reaches, the last row of the group', () => {
    const html = render(<SettingsScreen onSignOut={noop} />);
    expect(all(html, (e) => e.attrs['data-testid'] === 'signout-button')).toHaveLength(1);
    expect(rowsIn(html).at(-1)).toBe('signout-button');
    const out = byId(html, 'signout-button')!;
    expect(out.tag).toBe('button');
    expect(out.attrs['tabindex']).toBeUndefined();
    expect(out.attrs['disabled']).toBeUndefined();
    expect(all(out, (e) => (e.attrs['class'] ?? '').split(' ').includes('row-chevron'))).toEqual([]);
  });
  it('STORY-105 AC3 More keeps Family, Activity, Settings', () => {
    expect(rowsIn(render(<MoreScreen />))).toEqual(['more-family', 'more-activity', 'more-settings']);
  });
});
