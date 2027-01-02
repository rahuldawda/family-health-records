// STORY-102 (Android): the colours and mode in effect (docs/design/appearance.md). The saved choice is read before the first render, so the first
// screen already has it. The one place in the app that reads the phone's light or dark, and the one that reads or writes the stored choice:
// no sign-out or wipe touches it.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Appearance as PhoneAppearance, useColorScheme, View } from 'react-native';
import { Text } from './text.tsx';
import { StatusBar } from 'expo-status-bar';
import { parseAppearance, resolveMode, storedAppearance, type Appearance } from '@fhr/core';
import { color, defaultPalette, palettes, type ColorScheme, type Palette } from '@fhr/ui';
import * as store from '../modules/fhr-appearance';

export interface AppearanceValue extends Appearance {
  resolved: 'light' | 'dark';
  /** The group whose last choice could not be saved: it applies now and is lost when the app is closed. */
  unsaved: 'palette' | 'mode' | null;
  choose: (group: 'palette' | 'mode', change: Partial<Appearance>) => void;
}

const Context = createContext<AppearanceValue | null>(null);

const read = (): Appearance => {
  try { return parseAppearance(store.get()); } catch { return parseAppearance(null); }
};

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Appearance & { unsaved: AppearanceValue['unsaved'] }>(() => ({ ...read(), unsaved: null }));
  const phone = useColorScheme();
  // Dialogs, pickers and the keyboard are drawn by the phone: tell it the chosen mode. "unspecified" hands it back to the phone.
  useEffect(() => {
    try { PhoneAppearance.setColorScheme(state.mode === 'system' ? 'unspecified' : state.mode); } catch { /* the app's own screens do not depend on it */ }
  }, [state.mode]);
  const choose: AppearanceValue['choose'] = (group, change) => {
    const { palette, mode } = { ...state, ...change };
    let unsaved: AppearanceValue['unsaved'] = null;
    try { store.set(storedAppearance({ palette, mode })); } catch { unsaved = group; }
    setState({ palette, mode, unsaved });
  };
  return <Context.Provider value={{ ...state, resolved: resolveMode(state.mode, phone === 'dark'), choose }}>{children}</Context.Provider>;
}

/** The provider's value, or null where there is none. Screen tests call components as plain functions or stand in for useContext: that is also "none". */
function useProvided(): AppearanceValue | null {
  try {
    const value = useContext(Context);
    return value && typeof value === 'object' && 'resolved' in value ? value : null;
  } catch {
    return null;
  }
}

/** The choice in effect. With no provider (the crash screen's safety net, tests): Green, following the phone. */
export function useAppearance(): AppearanceValue {
  const provided = useProvided();
  const phone = useColorScheme();
  return provided ?? { palette: defaultPalette, mode: 'system', resolved: phone === 'dark' ? 'dark' : 'light', unsaved: null, choose: () => {} };
}

export function useColors(): ColorScheme {
  const provided = useProvided();
  const phone = useColorScheme();
  return provided ? palettes[provided.palette][provided.resolved] : color[phone === 'dark' ? 'dark' : 'light'];
}

/** The colours of one theme in the light or dark in effect: the colour choice shows all four. */
export function useThemeColors(theme: Palette | undefined): ColorScheme {
  const own = useColors();
  const { resolved } = useAppearance();
  return theme ? palettes[theme][resolved] : own;
}

/** Status and navigation bar buttons follow the app's mode, not the phone's (AC16). */
export function AppearanceStatusBar() {
  const { resolved } = useAppearance();
  useEffect(() => {
    try { store.setNavigationBar(resolved === 'dark'); } catch { /* the bar keeps its buttons */ }
  }, [resolved]);
  return <StatusBar style={resolved === 'dark' ? 'light' : 'dark'} />;
}

/**
 * For the test build only (app/_layout.tsx renders it behind that switch and passes the id, so a release bundle holds neither): what is in effect, as "wine-system-dark" (AC6).
 * `top` is the status bar's height. Android tells a test driver that a view lying wholly under another window is not visible, so under the status bar the driver never sees this one (job 159271130815).
 */
export function AppearanceState({ id, top }: { id: string; top: number }) {
  const { palette, mode, resolved } = useAppearance();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top, left: 0 }}>
      <Text testID={id} style={{ fontSize: 8, lineHeight: 8 /* ends where a page begins, 8 under the status bar: the pictures of the install guide are cut there */ }}>{`${palette}-${mode}-${resolved}`}</Text>
    </View>
  );
}
