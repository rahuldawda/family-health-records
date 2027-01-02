// STORY-129: the Standard sizes became those of a regular app, and Calm did not change. Many places draw a Standard size for everybody (a message, a form that has no Calm design). This is where they get it from:
// the sizes of a regular app for most people, and the sizes they have always had for a person in Calm.
import { createContext, useContext, type ReactNode } from 'react';
import { gapInCalm, gapPhone, radius, radiusInCalm, size, sizeInCalm, type, typeInCalm, typeInCalmClose, type TypeStyle } from '@fhr/ui';

export interface RegularSizes {
  type: Record<keyof typeof type, TypeStyle>;
  /** Main buttons and fields. */ main: number;
  /** A list row. */ row: number;
  gap: { top: number; section: number };
  /** The person pages and Trends set their lines a little closer in Calm; in Standard these are the ordinary body, caption and sheet title. */
  close: { body: TypeStyle; small: TypeStyle; title: TypeStyle };
}

const REGULAR: RegularSizes = { type, main: size.targetMain, row: size.row, gap: gapPhone, close: { body: type.body, small: type.bodySmall, title: { ...type.titleLarge, weight: 700 } } };
const IN_CALM: RegularSizes = {
  type: typeInCalm, main: sizeInCalm.targetMain, row: sizeInCalm.row, gap: gapInCalm,
  close: typeInCalmClose,
};
const PersonInCalm = createContext(false);
/** Put once around the whole app: is the person who looks at it in Calm? */
export function LookSizes({ calm, children }: { calm: boolean; children: ReactNode }) {
  return <PersonInCalm.Provider value={calm}>{children}</PersonInCalm.Provider>;
}
/** Compared with `true`: a test may stand in for useContext with another value. */
export const useInCalm = (): boolean => useContext(PersonInCalm) === true;
export const regularSizes = (calm: boolean): RegularSizes => (calm ? IN_CALM : REGULAR);
/** `calm`: the component has been told that it is drawn in Calm. Otherwise the app knows. */
export function useRegular(calm?: boolean): RegularSizes {
  const inCalm = useInCalm();
  return regularSizes(calm === true || inCalm);
}
/** A type token as a text style: its size and line. */
export const asText = (x: { size: number; lineHeight: number }) => ({ fontSize: x.size, lineHeight: x.lineHeight });
/** The corners: the look's for everybody, and the ones it had for a person in Calm (STORY-132). Outside a screen being drawn (a test calls a component as a plain function) there is no context: the look's. */
export function useRadius(): Record<keyof typeof radius, number> {
  try { return useInCalm() ? radiusInCalm : radius; } catch { return radius; }
}
