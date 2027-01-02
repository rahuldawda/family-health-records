// STORY-025 AC-5 (Android, S5-B9 design round): the loaded Reports list is kept only on Back from a report; every other way into the tab reads the reports again. The behaviour of the list
// itself is in packages/core/test/STORY-025.reports-list-controller.test.ts; this holds the wiring of the Android host.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = (f: string) => readFileSync(join(import.meta.dirname, '../src', f), 'utf8');

describe('STORY-025 AC-5 the Android Reports list is reloaded unless the person comes Back from a report', () => {
  it('STORY-025 AC-5 the tab asks for a reload unless it was opened by a Back (returnTo), and tells the host once it has used the return', () => {
    const s = src('reports/ReportsTab.tsx');
    expect(s).toMatch(/useRef\(!!p\.returnTo\)/);
    expect(s).toMatch(/load\(\{ profileIds: ids, key: scopeKey \}, reload\)/);
    expect(s).toContain('onReturned?.()');
  });
  it('STORY-025 AC-5 the host passes a return only between Back from a report and the screen it returns to, and clears it when a report is opened', () => {
    const s = src('AppRoot.tsx');
    expect(s).toMatch(/returnTo=\{returning && report\?\.from === 'reports'/);
    expect(s).toMatch(/setReturning\(true\)/);
    expect((s.match(/setReturning\(false\); setReport/g) ?? []).length).toBe(4); // the fourth: "See the report" after its values were checked (STORY-134)
  });
});

describe('STORY-025 AC-4 the Android list is `reports-list` only once the first page has loaded', () => {
  it('STORY-025 AC-4 the scroll view (and Calm\'s wrapper) get the id only in the ready state, so no loading, empty, error or offline state carries it', () => {
    const s = src('reports/ReportsTab.tsx');
    expect(s).toMatch(/const listId = pc\.status === 'ready' && st\.status === 'ready' \? 'reports-list' : undefined/);
    expect(s).toMatch(/ref=\{scroll\} testID=\{listId\} stickyHeaderIndices=\{sticky\}/);
    expect((s.match(/'reports-list'/g) ?? []).length).toBe(1);
  });
});

describe('STORY-025 AC-5 "Go to year" scrolls to the year\'s wrapper, not to the heading inside it', () => {
  it('STORY-025 AC-5 the jump target is the wrapper offset in the scrolled content', async () => {
    const { jumpTarget } = await import('../src/reports/jump.ts');
    const wrappers = new Map([['2024', { y: 120 }], ['2016', { y: 4310 }]]);
    expect(jumpTarget(wrappers, '2016')).toBe(4310);
    expect(jumpTarget(wrappers, '2019')).toBeNull();
  });
  it('STORY-025 AC-5 the layout is recorded on the `reports-group-<year>` wrapper (a direct child of the scroll view), never on the heading text', () => {
    const s = src('reports/ReportsTab.tsx');
    expect(s).toMatch(/testID=\{`reports-group-\$\{g\.year\}`\} onLayout=\{\(e\) => \{ groupY\.current\.set\(g\.year/);
    expect(s).toContain('jumpTarget(groupY.current');
    const heading = s.slice(s.indexOf('accessibilityRole="header" testID={`reports-year-'), s.indexOf('accessibilityRole="header" testID={`reports-year-') + 200);
    expect(heading).not.toContain('onLayout');
  });
});
