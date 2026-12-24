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
  it.each([['owner', false, ['settings-look', 'settings-your-privacy', 'settings-about']], ['caregiver, member or viewer', true, ['settings-look', 'settings-your-privacy', 'settings-leave', 'settings-about']]] as const)(
    'STORY-105 AC1 AC3 %s: the same rows in the same order, in one group', (_role, showLeave, want) => {
      const html = render(<SettingsScreen uiMode="calm" showLeave={showLeave} onSignOut={noop} />);
      expect(rowsIn(html)).toEqual([...want]);
      // a chevron on each row, hidden from screen readers
      expect(all(html, (e) => (e.attrs['class'] ?? '').split(' ').includes('row-chevron') && e.attrs['aria-hidden'] === 'true')).toHaveLength(want.length);
    });
  it('STORY-105 AC1 "Sign out" is a text button under the group, not a row', () => {
    const html = render(<SettingsScreen onSignOut={noop} />);
    expect(rowsIn(html)).not.toContain('signout-button');
    expect(byId(html, 'signout-button')!.attrs['class']!.split(' ')).toContain('btn-text');
  });
  it('STORY-105 AC3 More keeps Family, Activity, Settings', () => {
    expect(rowsIn(render(<MoreScreen />))).toEqual(['more-family', 'more-activity', 'more-settings']);
  });
});
