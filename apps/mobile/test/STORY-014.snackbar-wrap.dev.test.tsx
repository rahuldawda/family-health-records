// STORY-014 (design section 151): a message with a button lets the button go under its words at large text, instead of squeezing the words into a narrow column beside it. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { type } from '@fhr/ui';
import type { ReviewState, ReviewStore } from '@fhr/core';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const { elements, by } = await import('./helpers/upload-rn.tsx');
const { Snackbar } = await import('../src/kit.tsx');
const { PageRemovedNote, DroppedNote } = await import('../src/upload/UploadNotes.tsx');
const { Snack } = await import('../src/review/Notices.tsx');
const { TextScaleProvider } = await import('../src/text-scale.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><TextScaleProvider>{el}</TextScaleProvider></I18nextProvider>).replace(/<!-- -->/g, '');
/** The row that holds the message, and the message. */
const row = (html: string, id: string) => {
  const text = by(html, id)!;
  const box = elements(html).filter((e) => e.at < text.at && e.props.style?.flexDirection === 'row').at(-1)!;
  return { wrap: box.props.style.flexWrap as string | undefined, words: Object.assign({}, ...[text.props.style].flat(3).filter(Boolean)) as Record<string, unknown> };
};
// the stand-in phone is at 200% text. No flexShrink or flexBasis: with them React Native keeps the button beside the words (src/text-scale.tsx).
const under = { wrap: 'wrap', words: expect.objectContaining({ flexGrow: 1, width: type.body.size * 10 * 2, maxWidth: '100%' }) as unknown };
const noShrink = (r: { words: Record<string, unknown> }) => { expect(r.words.flex ?? r.words.flexShrink ?? r.words.flexBasis).toBeUndefined(); return r; };

describe('STORY-014 a message with a button wraps at large text', () => {
  it('STORY-014 "Marked as matching. Undo" of the value check', () => {
    const state = { snackbar: { kind: 'matches', undo: true, seq: 1 } } as unknown as ReviewState;
    expect(noShrink(row(render(<Snack state={state} store={{} as ReviewStore} />), 'review-snackbar'))).toEqual(under);
  });
  it('STORY-014 "Page removed. Undo" of an upload', () => {
    expect(noShrink(row(render(<PageRemovedNote n={2} onUndo={() => {}} onDismiss={() => {}} />), 'upload-page-removed'))).toEqual(under);
  });
  it('STORY-014 every snackbar with Undo, such as a role change', () => {
    expect(noShrink(row(render(<Snackbar testID="role-snackbar" message="m" undoLabel="u" onUndo={() => {}} onDismiss={() => {}} />), 'role-snackbar'))).toEqual(under);
  });
  it('STORY-014 one without a button stays as it was', () => {
    expect(row(render(<DroppedNote onDismiss={() => {}} />), 'upload-dropped')).toEqual({ wrap: 'nowrap', words: expect.objectContaining({ flexGrow: 1, width: 0 }) as unknown });
  });
});
