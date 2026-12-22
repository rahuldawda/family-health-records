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
    expect((s.match(/setReturning\(false\); setReport/g) ?? []).length).toBe(3);
  });
});

describe('STORY-025 AC-4 the Android list marks itself once the first page has loaded', () => {
  it('STORY-025 AC-4 `reports-list` is drawn only in the loaded branch, above the first year group, and not in the loading, empty, error or offline branches', () => {
    const s = src('reports/ReportsTab.tsx');
    expect((s.match(/testID="reports-list"/g) ?? []).length).toBe(1);
    const at = s.indexOf('testID="reports-list"');
    expect(at).toBeGreaterThan(s.indexOf('const cl = st.count'));
    expect(at).toBeLessThan(s.indexOf('for (const g of st.groups)'));
    expect(s).toContain('collapsable={false}');
  });
});
