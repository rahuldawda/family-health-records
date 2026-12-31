import { createContext, useContext } from 'react';

/** The height of the phone's status bar for a full window (`Modal`) opened from inside `BelowStatusBar`, where `insets.top` reads 0. Outside of it 0, because there `insets.top` still has the height. */
export const StatusBarTop = createContext(0);
export const useStatusBarTop = (): number => useContext(StatusBarTop);
