// Test double for `react-native-svg` (qa-lead, S5-B7): each shape becomes the plain element of the same name with its attributes, so a test reads ids, labels, text and stroke patterns from the markup.
// Only the names ADR-011 rule 4 allows are exported (Svg, Path, Rect, G, Text, Circle): a component that imports another name gets undefined and fails to render, which is the point of the rule.
import { createElement, type ReactNode } from 'react';

const el = (tag: string) => {
  const Comp = (props: Record<string, unknown> & { children?: ReactNode }) => {
    const { testID, accessibilityLabel, accessibilityRole, children, ...rest } = props;
    const a: Record<string, unknown> = { ...rest };
    if (testID) a['data-testid'] = testID;
    if (accessibilityLabel) a['aria-label'] = accessibilityLabel;
    if (accessibilityRole) a.role = accessibilityRole;
    for (const k of Object.keys(a)) if (typeof a[k] === 'function') delete a[k];
    return createElement(tag, a, children as ReactNode);
  };
  Comp.displayName = tag;
  return Comp;
};
export const Svg = el('svg');
export const Path = el('path');
export const Rect = el('rect');
export const G = el('g');
export const Text = el('text');
export const Circle = el('circle');
export const svgStub = { __esModule: true, default: Svg, Svg, Path, Rect, G, Text, Circle };
