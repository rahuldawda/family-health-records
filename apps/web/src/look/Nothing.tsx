import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { askToAdd } from '../upload/ask.ts';

/**
 * A page with nothing to show yet, the same on Home, Reports and Trends (STORY-133 AC23): what it is, in the title's size, and the one thing to do. `entry` is the page's own "Add a report"; on a phone the way in is
 * "Add" in the bar, so the button here asks for the same. Nobody who may not add gets a button.
 */
export function Nothing({ words, testId, entry, canAdd = false, addId = 'empty-add', children }: { words: ReactNode; testId: string; entry?: ReactNode; canAdd?: boolean; addId?: string; children?: ReactNode }) {
  return <div className="look-nothing"><p className="look-empty" data-testid={testId}>{words}</p>{children}{entry ?? (canAdd ? <AddHere testId={addId} /> : null)}</div>;
}
/** "Add a report" where the page has no entry of its own. */
export function AddHere({ testId = 'empty-add' }: { testId?: string }) {
  const { t } = useTranslation();
  return <button type="button" className="look-button look-button--fill" data-testid={testId} onClick={askToAdd}>{t('upload.open')}</button>;
}
