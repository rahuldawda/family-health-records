import { memo } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { fitStrip, type StripCut } from '@fhr/core';
import { paper, radius, size, space } from '@fhr/ui';
import { Button, useColors, useScale } from '../../kit.tsx';
import { Text } from '../../text.tsx';
import type { CheckLayout } from './layout.ts';
import type { StripState } from './useStrips.ts';

const SIDE = 8;
/** A real piece of the page, never redrawn: the strip clipped to the piece. */
function Piece({ src, cut, x, w, scale }: { src: string; cut: Pick<StripCut, 'w' | 'h'>; x: number; w: number; scale: number }) {
  return (
    <View style={{ width: w * scale, height: cut.h * scale, overflow: 'hidden' }}>
      <Image source={{ uri: src }} accessible={false} fadeDuration={0} resizeMode="stretch" style={{ position: 'absolute', left: -x * scale, top: 0, width: cut.w * scale, height: cut.h * scale }} />
    </View>
  );
}

/**
 * The row as the paper prints it, cut from the page: whole where its letters are then large enough, else in real pieces, the name above and the numbers below. A press opens the page at this row. Where the letters
 * cannot be made large enough the row is shown small, with "Open the page". The paper is white in light and dark.
 */
export const StripPicture = memo(function StripPicture(p: { id: string; state: StripState | undefined; /** What TalkBack says of the picture. */ alt: string; /** The room for it. */ width: number; layout: CheckLayout; onOpen: (id: string) => void; onRetry: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const sc = useScale();
  const frame = { borderRadius: radius.mark, borderWidth: 1, borderColor: c.edge, paddingHorizontal: SIDE, paddingVertical: space[2], minHeight: size.target, justifyContent: 'center' } as const;
  if (p.state === undefined) return <View style={{ ...frame, minHeight: 72, backgroundColor: c.surfaceContainer }}><Text testID={`check-picture-loading-${p.id}`} style={{ ...sc.small, color: c.ink2 }}>{t('review.crop.loading')}</Text></View>;
  if (p.state === 'failed') {
    return (
      <View testID={`check-picture-failed-${p.id}`}>
        <Text style={{ ...sc.body, color: c.ink }}>{t('checkAll.pictureFailed')}</Text>
        <View style={{ alignItems: 'flex-start' }}><Button kind="text" compact flush testID={`check-picture-retry-${p.id}`} label={t('common.tryAgain')} onPress={p.onRetry} /></View>
      </View>
    );
  }
  const { src, cut, heading } = p.state;
  const box = Math.max(40, p.width - 2 * SIDE - 2);
  const fit = fitStrip(cut, box, p.layout.least, p.layout.most);
  const pieces = fit.k === 'pieces' ? cut.pieces : [{ x: 0, w: cut.w }];
  const parts = pieces.map((x) => <Piece key={x.x} src={src} cut={cut} x={x.x} w={x.w} scale={Math.min(fit.scale, box / x.w)} />);
  const line = { flexDirection: 'row', flexWrap: 'wrap', columnGap: space[4] } as const;
  const top = heading ? heading.cut.pieces[0] ?? { x: 0, w: heading.cut.w } : null;
  return (
    <View>
      <Pressable testID={`check-picture-${p.id}`} accessibilityRole="imagebutton" accessibilityLabel={p.alt} accessibilityHint={t('checkAll.openPage')} onPress={() => p.onOpen(p.id)} style={{ ...frame, backgroundColor: paper }}>
        {heading && top ? <Piece src={heading.src} cut={heading.cut} x={top.x} w={top.w} scale={Math.min(p.layout.most / heading.cut.letter, box / top.w)} /> : null}
        {fit.k === 'pieces' ? <><View style={line}>{parts[0]}</View><View style={line}>{parts.slice(1)}</View></> : parts}
      </Pressable>
      {fit.k === 'small' ? <View style={{ alignItems: 'flex-start' }}><Button kind="text" compact flush testID={`check-open-page-${p.id}`} label={t('checkAll.openPage')} onPress={() => p.onOpen(p.id)} /></View> : null}
    </View>
  );
});
