// STORY-110, design verdict on d7fe6c49 (web): the points that a test without a browser can hold.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { UpdateNeededScreen } from '../src/UpdateNeededScreen.tsx';

const read = (file: string) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
const noop = () => {};

describe('STORY-110 design verdict (web)', () => {
  it('STORY-110 AC7 offline, "Needs a connection" stands directly under the grey "Load the page again"', () => {
    const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><UpdateNeededScreen familyCanSee={false} online={false} onReload={noop} onSignOut={noop} onDownload={noop} onDelete={noop} /></I18nextProvider>);
    expect(html).toMatch(/data-testid="update-needed-get"[^>]*>Load the page again<\/button><p id="update-offline"[^>]*>Needs a connection<\/p>/);
  });
  it('STORY-110 AC13 the note about the kept account comes to everyone who withdrew before, not only right after "Keep my account"', () => {
    expect(read('App.tsx')).toContain("note={gate.kept || gate.withdrewBefore ? t('del.keptAgree') : undefined}");
  });
  it('STORY-110 AC16 "Choose each one" shows only while there is a person to choose', () => {
    expect(read('OwnerExit.tsx')).toContain('{holding.length > 0 ? <p data-testid="held-body">');
  });
  it('STORY-110 AC16 AC17 rows: the arrow at the right end, off rows look off, Calm sizes, and tick words that are not split', () => {
    const css = read('styles.css');
    for (const rule of [
      '.row.person-row { display: flex; align-items: center;',
      ".consent-data .row[aria-disabled='true'], .row.person-row[aria-disabled='true'] { color: var(--color-on-surface-variant); text-decoration: none;",
      "html[data-ui-mode='calm'] .block-title, html[data-ui-mode='calm'] #withdraw-title { font-size: var(--type-calm-title-size);",
      "html[data-ui-mode='calm'] .chip { font-size: var(--type-calm-body-small-size);",
      '.check-row span { flex: 1 1 9em; min-width: 0; }',
    ]) expect(css, rule).toContain(rule);
  });
});
