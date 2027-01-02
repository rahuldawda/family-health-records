// STORY-132 (docs/design/look/components.md section 3): how a field and a row of a choice look in the new look, for the forms with their own markup. Calm keeps its own.
import { radius, space, typeLook, type ColorScheme } from '@fhr/ui';
import { asText } from './regular-sizes.tsx';

/** The small label above a field. */
export const fieldLabel = (c: ColorScheme) => ({ ...asText(typeLook.quiet), color: c.ink2, marginTop: space[5], marginBottom: 6 });
/** The line and the ground of a field. */
export const fieldBox = (c: ColorScheme, invalid?: boolean) => ({ borderWidth: invalid ? 2 : 1, borderColor: invalid ? c.error : c.edge, borderRadius: radius.control, backgroundColor: c.surfaceContainer });
/** A row that is chosen or opened: no box around it. */
export const flatRow = { borderWidth: 0, borderRadius: 0, paddingHorizontal: 0, marginBottom: 0, backgroundColor: 'transparent' } as const;
