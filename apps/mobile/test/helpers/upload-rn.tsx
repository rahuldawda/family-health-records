// A recording double of react-native for the S5-A7 screen tests (the same double as S5-B3's recording-rn.tsx, kept under its own name so the two branches do not collide): every prop a screen gives a component is written into data-props.
// Use: vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative); then elements(html) and by(html, id).
import { createElement, type ReactNode } from 'react';

const flatten = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flatten)) : s && typeof s === 'object' ? { ...(s as object) } : {});
const TAG: Record<string, string> = { Text: 'p', TextInput: 'input', Pressable: 'button', TouchableOpacity: 'button', Switch: 'input', View: 'div', ScrollView: 'div', FlatList: 'div' };
const rec = (name: string) => (props: Record<string, unknown> & { children?: ReactNode }) => {
  const { children, testID, ...others } = props;
  return createElement(TAG[name] ?? 'div', { 'data-testid': testID as string | undefined, 'data-kind': name, 'data-props': JSON.stringify({ ...others, style: flatten(others.style), onPress: undefined, onChangeText: undefined, onValueChange: undefined }) }, name === 'TextInput' || name === 'Switch' ? undefined : children);
};
export const recordingReactNative = new Proxy({ StyleSheet: { create: <T,>(s: T) => s, flatten }, Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default }, useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 2 }), __esModule: true } as Record<string, unknown>, {
  get(t, k: string) { if (k in t) return t[k]; if (k === 'default') return t; if (typeof k !== 'string' || k === 'then') return undefined; return /^use[A-Z]/.test(k) ? () => undefined : rec(k); },
  has: () => true,
});
export const safeAreaStub = { useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
export interface El { id: string | null; kind: string; props: Record<string, unknown> & { style: Record<string, unknown> }; text: string; at: number }
/** every element drawn, in order, with its props and the text inside it */
export function elements(html: string): El[] {
  const out: El[] = []; const re = /<(p|input|button|div)\b([^>]*?data-kind="([^"]+)"[^>]*)>/g; let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[2]!; const id = /data-testid="([^"]+)"/.exec(attrs)?.[1] ?? null; const raw = /data-props="([^"]*)"/.exec(attrs)?.[1] ?? '{}';
    const close = m[1] === 'input' ? m.index + m[0].length : html.indexOf(`</${m[1]}>`, m.index);
    out.push({ id, kind: m[3]!, props: JSON.parse(decode(raw)), at: m.index, text: m[1] === 'input' ? '' : decode(html.slice(m.index + m[0].length, close < 0 ? undefined : close).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() });
  }
  return out;
}
export const by = (html: string, id: string) => elements(html).find((e) => e.id === id);
/** all the text of the page, as one string, in order */
export const pageText = (html: string) => decode(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
