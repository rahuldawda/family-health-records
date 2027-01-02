import { createContext, useContext } from 'react';

/** Opens "About and disclaimer" over the page (read-more.tsx). Apart from it, so that the footer does not pull the licences into every screen. */
export const ReadMoreContext = createContext<() => void>(() => {});
export const useReadMore = (): (() => void) => useContext(ReadMoreContext);
