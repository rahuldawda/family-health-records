import { Image, View } from 'react-native';

const DATA = 'data:image/png;base64,';
/** A part of a picture that is already in memory (STORY-134: one piece of a row cut from a report page), from `x` and `w` wide in the picture's own pixels, drawn at `scale`. Real pixels, moved and sized only. Nothing but
 * such a picture is drawn. Fresco keeps only pictures from the network on disk (STORY-080), so this one is never written to the phone. */
export function Cut({ src, sheet, x, w, scale }: { src: string; sheet: { w: number; h: number }; x: number; w: number; scale: number }) {
  if (!src.startsWith(DATA)) return null;
  return (
    <View style={{ width: w * scale, height: sheet.h * scale, overflow: 'hidden' }}>
      <Image source={{ uri: src }} accessible={false} fadeDuration={0} resizeMode="stretch" style={{ position: 'absolute', left: -x * scale, top: 0, width: sheet.w * scale, height: sheet.h * scale }} />
    </View>
  );
}
