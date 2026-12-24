// STORY-026 AC-8 (web unit): the tooltip of the point that has keyboard focus stays when the pointer leaves the chart. A page that scrolls or reflows under
// a resting mouse makes the pointer "leave" (Tab to a point does that). Synthetic ids only.
import { describe, expect, it } from 'vitest';
import { tipAfterPointerLeaves } from '../src/trends/TrendChart.tsx';

describe('STORY-026 AC-8 the tooltip when the pointer leaves the chart', () => {
  it('STORY-026 AC-8 a point has the focus: its tooltip stays', () => {
    expect(tipAfterPointerLeaves('p-2', 'p-2')).toBe('p-2');
  });
  it('STORY-026 AC-8 the pointer had moved the tooltip to another point: it goes back to the focused one', () => {
    expect(tipAfterPointerLeaves('p-5', 'p-2')).toBe('p-2');
  });
  it('STORY-026 AC-8 no point has the focus (hover only): the tooltip closes', () => {
    expect(tipAfterPointerLeaves('p-5', null)).toBeNull();
  });
  it('STORY-026 AC-8 a tooltip closed with Escape does not come back', () => {
    expect(tipAfterPointerLeaves(null, 'p-2')).toBeNull();
  });
});
