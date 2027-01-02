/** A part of a picture that is already in memory (STORY-127: one piece of a row cut from a report page), from `x` and `w` wide in the picture's own pixels, drawn at `scale`. Real pixels, moved and sized only. */
export function Cut({ src, alt, sheet, x, w, y = 0, h = sheet.h, scale }: { src: string; alt: string; sheet: { w: number; h: number }; x: number; w: number; y?: number; h?: number; scale: number }) {
  if (!src.startsWith('data:image/')) return null;
  return (
    <span className="picture-cut" style={{ width: `${w * scale}px`, height: `${h * scale}px` }}>
      <img src={src} alt={alt} draggable="false" decoding="async" style={{ width: `${sheet.w * scale}px`, height: `${sheet.h * scale}px`, marginLeft: `${-x * scale}px`, marginTop: `${-y * scale}px` }} />
    </span>
  );
}
