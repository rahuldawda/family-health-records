// STORY-088 AC13 AC14 with design contract STORY-110 3c (Android): a person who chose Calm never lands on a Standard-size Family page from "Delete my account", and "Back" on the
// Family list returns to the delete screen. AppRoot needs native modules, so its wiring is read from the source, as STORY-088.delete-owner-transfer does.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { size } from '@fhr/ui';
import { by, elements } from './helpers/recording-rn.tsx';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { ScaleProvider, CheckRow, RadioRow, Field } = await import('../src/kit.tsx');
const { FamilyScreen } = await import('../src/FamilyScreen.tsx');
const { PeopleAndRolesScreen } = await import('../src/PeopleAndRolesScreen.tsx');

const calm = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ScaleProvider scale="calm">{el}</ScaleProvider></I18nextProvider>);
const noop = () => {};
const sizeOf = (html: string, words: string) => elements(html).find((e) => e.kind === 'Text' && e.text === words)?.props.style.fontSize;

describe('STORY-088 AC13 AC14 Calm sizes on the Family pages (design contract STORY-110 3c)', () => {
  const list = () => calm(<FamilyScreen role="owner" people={[{ id: 'p', name: 'Nani', age: 76, hasSignIn: false }]} onBack={noop} onOpenPerson={noop} onApprove={noop} onAdd={noop} onInvite={noop} onRoles={noop} onRequests={noop} onLeave={noop} leaveRequests={1} />);
  it('STORY-088 AC14 the Family list: rows at least 80, name 26, age and chips 20, action rows 80, Add button 64', () => {
    const html = list();
    expect(by(html, 'family-person-p')?.props.style.minHeight).toBe(80);
    expect(sizeOf(html, 'Nani')).toBe(26);
    expect(sizeOf(html, 'Age 76')).toBe(20);
    expect(sizeOf(html, 'No phone')).toBe(20);
    for (const id of ['family-invite', 'family-roles', 'family-requests']) {
      expect(by(html, id)?.props.style.minHeight, id).toBeGreaterThanOrEqual(size.targetCalm);
      expect(by(html, id)?.props.style.minHeight, id).toBe(size.rowCalm);
    }
    expect(by(html, 'family-add')?.props.style.minHeight).toBe(size.targetCalm);
  });
  it('STORY-088 AC13 ticks and radio rows are at least 80 with text 22, a field is 64', () => {
    const html = calm(<><CheckRow testID="tick" label="I agree" checked={false} onPress={noop} /><RadioRow testID="radio" title="Sita" checked={false} onPress={noop} /><Field testID="field" label="Name" value="" onChangeText={noop} /></>);
    const rows = elements(html).filter((e) => e.props.style.minHeight === 80);
    expect(rows).toHaveLength(2);
    expect(sizeOf(html, 'I agree')).toBe(22);
    expect(sizeOf(html, 'Sita')).toBe(22);
    expect(by(html, 'field')?.props.style).toMatchObject({ minHeight: 64, fontSize: 22 });
  });
  it('STORY-088 AC13 "People and roles": rows at least 80, name 26, role 20', () => {
    const html = calm(<PeopleAndRolesScreen members={[{ id: 's', name: 'Sita', role: 'member' }]} failed={false} onOpen={noop} onTransfer={noop} onBack={noop} />);
    expect(by(html, 'roles-member-s')?.props.style.minHeight).toBe(80);
    expect(sizeOf(html, 'Sita')).toBe(26);
  });
  const app = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
  it('STORY-088 AC13 AC14 every Family page a Calm person opens is in the Calm sizes', () => {
    expect(app).toMatch(/<ScaleProvider scale=\{look\.mode === 'calm' && \(screen === 'settings' \|\| screen === 'settingsPrivacy' \|\| screen === 'family'\) \? 'calm' : 'standard'\}>/);
  });
  it('STORY-088 AC14 for a Calm person "Back" on the Family list returns to the delete screen', () => {
    expect(app).toMatch(/else if \(look\.mode === 'calm'\) \{ setScreen\('settingsPrivacy'\); setDeleteOpen\(true\); \}/);
  });
});
