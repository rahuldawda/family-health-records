// STORY-132 (drawings 16 to 19): small parts of the quiet pages (privacy, consent, export, delete): lines with a dot, the steps of a page, and how far something is.
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { radius, space } from '@fhr/ui';
import { useColors } from './appearance.tsx';
import { Body, useScale } from './kit.tsx';
import { useTextScale } from './text-scale.tsx';

const BAR = 3;
const DOT = 4;

/** Lines that belong together: a dot before each one in the new look, the plain lines in Calm. The dot is a drawing, so TalkBack reads only the words. */
export function Bullets({ lines }: { lines: readonly string[] }) {
  const c = useColors();
  const sc = useScale();
  const k = Math.max(useTextScale(), 1); // in the middle of the first line, also in large text
  if (!sc.look) return <>{lines.map((x) => <Body key={x}>{x}</Body>)}</>;
  return (
    <View style={{ marginBottom: space[4] }}>
      {lines.map((x, i) => (
        <View key={x} style={{ flexDirection: 'row', marginTop: i === 0 ? 0 : space[3] }}>
          <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ height: sc.body.lineHeight * k, width: space[5], justifyContent: 'center', paddingLeft: DOT }}>
            <View style={{ width: DOT, height: DOT, borderRadius: radius.full, backgroundColor: c.ink3 }} />
          </View>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}><Body tight>{x}</Body></View>
        </View>
      ))}
    </View>
  );
}

/** Which step of a few this is, as a row of short lines. The words "Step 2 of 4" say the same, so TalkBack skips it. */
export function StepLine({ n, of }: { n: number; of: number }) {
  const c = useColors();
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ flexDirection: 'row', gap: space[1], marginTop: space[2], marginBottom: space[3] }}>
      {Array.from({ length: of }, (_, i) => <View key={i} style={{ flexGrow: 1, flexBasis: 0, height: BAR, borderRadius: radius.full, backgroundColor: i < n ? c.ink : c.line }} />)}
    </View>
  );
}

/** How far something is, 0 to 1. The words beside it say the same in numbers. */
export function DoneLine({ part }: { part: number }) {
  const c = useColors();
  const to = Math.min(Math.max(part, 0), 1);
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ height: BAR, borderRadius: radius.full, backgroundColor: c.line, marginTop: space[2], marginBottom: space[5] }}>
      <View style={{ width: `${Math.round(to * 100)}%`, height: BAR, borderRadius: radius.full, backgroundColor: c.ink }} />
    </View>
  );
}

/** Something at the left edge, as wide as its words (a button of words under a text). */
export function AtLeft({ children }: { children: ReactNode }) {
  return <View style={{ alignItems: 'flex-start' }}>{children}</View>;
}
