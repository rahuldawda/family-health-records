// STORY-009, STORY-014: a swipe up or down that starts on a text field scrolls the page. Android decides this in the native box
// (FhrScrollOverFieldView.kt, which a test here cannot run); these hold that every field stands in it and that the box is wired up.
import { readdirSync, readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);

const { ScrollOverField, attachScrollOverField } = await import('../src/scroll-over-field.ts');

const at = (path: string) => new URL(`../${path}`, import.meta.url);
const sources = (dir: string): string[] => readdirSync(at(dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? sources(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));
const read = (path: string) => readFileSync(at(path), 'utf8');
/** The text outside every box: what stays when each `<ScrollOverField>...</ScrollOverField>` is taken out. */
const outside = (code: string) => code.replace(/<ScrollOverField>[\s\S]*?<\/ScrollOverField>/g, '');

afterEach(() => attachScrollOverField(null));

describe('STORY-009 STORY-014 a swipe over a text field scrolls the page', () => {
  it('STORY-009 STORY-014 every text field of the app stands in the box', () => {
    const all = [...sources('src'), ...sources('app')];
    // `input` of review/fields.tsx is drawn once, through the box
    const bare = all.filter((f) => f !== 'src/review/fields.tsx' && /<TextInput[\s/>]/.test(outside(read(f))));
    expect(bare).toEqual([]);
    const fields = read('src/review/fields.tsx');
    expect(fields.match(/<TextInput\b/g)).toHaveLength(1);
    expect(fields).toContain('<ScrollOverField>{p.focusOnOpen ? <FocusOnOpen open>{input}</FocusOnOpen> : input}</ScrollOverField>');
  });

  it('STORY-014 the box holds the field, and without the native box the field is drawn as it is', () => {
    const field = <ScrollOverField><span>field</span></ScrollOverField>;
    expect(renderToString(field)).toBe('<span>field</span>');
    attachScrollOverField(({ children }) => <div data-box="">{children}</div>);
    expect(renderToString(field)).toBe('<div data-box=""><span>field</span></div>');
  });

  it('STORY-009 the native view is registered and attached at start', () => {
    const config = JSON.parse(read('modules/fhr-keyboard-inset/expo-module.config.json')) as { android: { modules: string[] } };
    expect(config.android.modules).toContain('dev.fhr.keyboardinset.FhrScrollOverFieldModule');
    expect(read('modules/fhr-keyboard-inset/android/src/main/java/dev/fhr/keyboardinset/FhrScrollOverFieldModule.kt')).toContain('Name("FhrScrollOverField")');
    expect(read('modules/fhr-keyboard-inset/index.ts')).toContain("requireNativeView<{ children?: ReactNode }>('FhrScrollOverField')");
    expect(read('app/index.tsx')).toContain('attachScrollOverField(ScrollOver);');
  });
});
