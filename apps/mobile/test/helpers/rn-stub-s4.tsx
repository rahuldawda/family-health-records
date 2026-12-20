// Slice 4 test double for `react-native` (qa-lead): the slice 3 stub's behaviour plus the props the CM-1 and Calm shell tests read. A separate file, so the
// approved stub (rn-stub.tsx) is unchanged. Differences from it: `style` is passed through (arrays flattened, so tests read min-height and font-size),
// accessibilityState.selected -> aria-selected, accessibilityHint -> aria-description, numberOfLines -> data-number-of-lines,
// allowFontScaling={false} -> data-allow-font-scaling="false", and the font scale can be set: `makeReactNativeStub({ fontScale: 2 })`.
import { createElement, type ReactNode } from 'react';

const TAGS: Record<string, string> = { Pressable: 'button', TouchableOpacity: 'button', TouchableHighlight: 'button', Button: 'button', TextInput: 'input', Text: 'span', Image: 'img', Switch: 'input' };
const flat = (v: unknown): Record<string, unknown> => (Array.isArray(v) ? Object.assign({}, ...v.map(flat)) : v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
const ROLE: Record<string, string> = { header: 'heading', button: 'button', link: 'link', checkbox: 'checkbox', switch: 'switch' };

function host(name: string) {
  const Comp = (props: Record<string, unknown> & { children?: ReactNode }) => {
    const { testID, accessibilityRole, accessibilityLabel, accessibilityState, title, children, value, secureTextEntry, keyboardType, ...rest } = props;
    const a: Record<string, unknown> = {};
    if (testID) a['data-testid'] = testID;
    if (accessibilityRole) a.role = ROLE[String(accessibilityRole)] ?? String(accessibilityRole);
    if (accessibilityLabel) a['aria-label'] = accessibilityLabel;
    const st = accessibilityState as { checked?: boolean; disabled?: boolean; selected?: boolean } | undefined;
    if (st?.selected !== undefined) a['aria-selected'] = String(st.selected);
    if (typeof rest.accessibilityHint === 'string') a['aria-description'] = rest.accessibilityHint;
    if (rest.numberOfLines !== undefined) a['data-number-of-lines'] = String(rest.numberOfLines);
    if (rest.allowFontScaling === false) a['data-allow-font-scaling'] = 'false';
    const sty = flat(rest.style);
    if (Object.keys(sty).length > 0) a.style = sty;
    if (st?.checked !== undefined) a['aria-checked'] = String(st.checked);
    if (st?.disabled !== undefined) a['aria-disabled'] = String(st.disabled);
    if (name === 'Switch' && typeof value === 'boolean') a['aria-checked'] = String(value);
    if (name === 'TextInput') {
      a.type = secureTextEntry ? 'password' : keyboardType === 'email-address' ? 'email' : 'text';
      if (typeof value === 'string') a.value = value;
      if (typeof rest.placeholder === 'string') a.placeholder = rest.placeholder;
    }
    if (name === 'Switch') a.type = 'checkbox';
    if (name === 'Image' && typeof rest.accessibilityLabel === 'string') a.alt = rest.accessibilityLabel;
    const kids = TAGS[name] === 'input' || TAGS[name] === 'img' ? undefined : (title ?? children);
    return createElement(TAGS[name] ?? 'div', a, kids as ReactNode);
  };
  Comp.displayName = name;
  return Comp;
}

export function makeReactNativeStub(o: { fontScale?: number; width?: number; height?: number } = {}) {
  const cache: Record<string, unknown> = {};
  return new Proxy(
    {
      StyleSheet: { create: <T,>(s: T) => s, flatten: (s: unknown) => s, hairlineWidth: 1, absoluteFill: {} },
      Platform: { OS: 'android', select: (x: Record<string, unknown>) => x.android ?? x.default },
      useColorScheme: () => 'light',
      useWindowDimensions: () => ({ width: o.width ?? 360, height: o.height ?? 800, scale: 1, fontScale: o.fontScale ?? 1 }),
      Linking: { openSettings: async () => {}, openURL: async () => {}, addEventListener: () => ({ remove() {} }), getInitialURL: async () => null },
      Alert: { alert() {} },
      AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
      __esModule: true,
    } as Record<string, unknown>,
    {
      get(target, key: string) {
        if (key in target) return target[key];
        if (key === 'default') return target;
        if (typeof key !== 'string' || key === 'then') return undefined;
        if (/^use[A-Z]/.test(key)) return () => undefined;
        return (cache[key] ??= host(key));
      },
      has: () => true,
    },
  );
}
export const reactNativeStub = makeReactNativeStub();

export const safeAreaStub = {
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaView: host('View'),
  SafeAreaProvider: ({ children }: { children?: ReactNode }) => children,
};
