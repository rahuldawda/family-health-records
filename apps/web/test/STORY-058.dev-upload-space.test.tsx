// STORY-058: "Add a report" stands above Settings on Home and arrives after the server's answer. Until then its room is kept, with nothing to read or press. Synthetic data only.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/upload/ports.ts', () => ({ uploadCap: () => 1_000_000, browserPorts: () => ({}) }));
vi.mock('../src/engines/pipeline.ts', () => ({ stopEngines: () => {} }));
const { UploadHost } = await import('../src/upload/UploadHost.tsx');

const before = (look: 'standard' | 'calm') => renderToStaticMarkup(<UploadHost api={{} as never} token={() => new Promise(() => {})} online look={look}>{(entry) => <main>{entry}<button type="button">settings</button></main>}</UploadHost>);

describe('STORY-058 the room of "Add a report" before the answer', () => {
  it.each(['standard', 'calm'] as const)('STORY-058 %s: the same boxes as the entry, hidden, and no button in them', (look) => {
    const html = before(look);
    const room = html.slice(html.indexOf('<main>') + 6, html.indexOf('<button'));
    expect(room).toMatch(/^<div class="upload-space"[^>]*aria-hidden="true"/);
    expect(room).toContain('upload-open');
    expect(room.includes('upload-open--calm')).toBe(look === 'calm');
    expect(room.includes('upload-dropzone')).toBe(look === 'standard');
    expect(room).not.toMatch(/<button|tabindex|role=|data-testid="add-report"/);
  });
  it('STORY-058 it is hidden by the stylesheet too, so nobody sees or reaches it', () => {
    expect(readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8')).toMatch(/\.upload-space \{ visibility: hidden; \}/);
  });
});
