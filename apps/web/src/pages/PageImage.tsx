import { useTranslation } from 'react-i18next';

export interface PageHighlight { x: number; y: number; w: number; h: number }
export interface PageImageProps { src?: string; alt?: string; highlight?: PageHighlight | null; scale?: number; width?: string; /** A picture that is already in memory as a data: address (the review's crop): drawn at once, not when it nears the window (WebKit lays a lazy image out at zero size). */ eager?: boolean }

/** The pictures the page's CSP lets load: a blob made in this tab, a data:image/ URL, or a path on our own origin. Anything else is not drawn (security S5-A6 R7). */
function allowedSrc(src: unknown): src is string {
  if (typeof src !== 'string') return false;
  const s = src.trim();
  if (s === '' || s !== src) return s !== '' && s === src;
  return s.startsWith('blob:') || s.startsWith('data:image/') || (s.startsWith('/') && !s.startsWith('//'));
}
const fraction = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
function boxOf(h: unknown): PageHighlight | null {
  if (typeof h !== 'object' || h === null) return null;
  const { x, y, w, h: height } = h as Record<string, unknown>;
  if (!fraction(x) || !fraction(y) || !fraction(w) || !fraction(height)) return null;
  if (x < 0 || y < 0 || w <= 0 || height <= 0 || x + w > 1 + 1e-9 || y + height > 1 + 1e-9) return null;
  return { x, y, w, h: height };
}
const pct = (n: number): string => `${Number((n * 100).toFixed(4))}%`;

/**
 * The one picture of a report page, stored or local (STORY-006, STORY-015 AC3). It draws only an address the CSP allows and only with a text alternative; otherwise it says the page cannot be shown. It never makes or
 * revokes a blob URL: whoever made one revokes it. The optional highlight is one decorative box in fractions of the page, drawn only when it fits the page.
 */
export function PageImage({ src, alt, highlight, scale, width, eager }: PageImageProps) {
  const { t } = useTranslation();
  if (!allowedSrc(src) || typeof alt !== 'string' || alt.trim() === '') return <p className="page-image-unavailable" data-testid="page-image-unavailable">{t('upload.pageUnavailable')}</p>;
  const box = boxOf(highlight);
  const factor = typeof scale === 'number' && Number.isFinite(scale) && scale > 0 ? scale : 1;
  return (
    <div className="page-image" style={{ position: 'relative', width: width ?? '100%' }}>
      <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding={eager ? 'sync' : 'async'} draggable="false" referrerPolicy="no-referrer" style={{ width: pct(factor), height: 'auto' }} />
      {box ? <span className="page-highlight" data-testid="page-highlight" aria-hidden="true" style={{ position: 'absolute', left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h), pointerEvents: 'none', border: '2px solid currentColor' }} /> : null}
    </div>
  );
}
