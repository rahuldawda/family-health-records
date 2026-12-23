// STORY-067: an invite link is never lost on the way into the app, and is acted on exactly once. The phone below follows the native order read from the
// sources (react-native 0.88.2, expo 58.1.4, expo-linking 58.0.17): expo-linking's activity listener keeps the link first, then React Native emits its `url` event,
// which reaches nobody when the React context does not exist yet or no JavaScript listener is registered.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createLinkInbox } from '../src/link-inbox.ts';

vi.mock('expo-linking', () => ({ addEventListener: () => ({ remove: () => {} }), getLinkingURL: () => null, clearInitialURL: () => {}, getInitialURL: async () => null }));
const { connectEarlyLinks, createEarlyLinks, ECHO_MS } = await import('../src/early-links.ts');

const LINK = 'https://x.test/join#t=a';
const OTHER = 'https://x.test/join#t=b';

function phone() {
  let kept: string | null = null;
  let launch: string | null = null;
  let answerLaunch = true;
  const listeners: ((e: { url: string }) => void)[] = [];
  return {
    linking: {
      addEventListener: (_: 'url', fn: (e: { url: string }) => void) => { listeners.push(fn); return { remove() {} }; },
      getLinkingURL: () => kept,
      clearInitialURL: () => { kept = null; },
      getInitialURL: () => (answerLaunch ? Promise.resolve(launch) : new Promise<string | null>(() => {})),
    },
    /** A tap on a link in a running or starting app. `emitted` false: React Native had no context or no listener. */
    tap(url: string, emitted = true) { kept = url; if (emitted) listeners.forEach((l) => l({ url })); },
    launchedWith(url: string, o: { kept: boolean }) { launch = url; if (o.kept) kept = url; },
    neverAnswersLaunch() { answerLaunch = false; },
    recreateActivity(url: string) { kept = url; }, // expo-linking's onCreate keeps the activity's launch link again; React Native emits nothing
    keptNatively: () => kept,
    emit: (url: string) => listeners.forEach((l) => l({ url })),
  };
}

function app(p: ReturnType<typeof phone>, now?: () => number) {
  const early = createEarlyLinks(now);
  connectEarlyLinks(early, p.linking);
  return early;
}

const settled = () => new Promise<void>((r) => setTimeout(r, 0));

describe('STORY-067 a link React Native dropped is recovered', () => {
  it('STORY-067 a tap before JavaScript listens reaches the app once', async () => {
    const p = phone(); p.tap(LINK, false);
    const got = vi.fn(); app(p).subscribe(got);
    await settled();
    expect(got.mock.calls).toEqual([[LINK, 'native']]);
    expect(p.keptNatively()).toBeNull();
  });
  it('STORY-067 a cold start with a link reaches the app once, though the kept copy and the launch link both hold it', async () => {
    const p = phone(); p.launchedWith(LINK, { kept: true });
    const got = vi.fn(); app(p).subscribe(got);
    await settled();
    expect(got.mock.calls).toEqual([[LINK, 'native']]);
  });
  it('STORY-067 the launch link is still used when there is no kept copy', async () => {
    const p = phone(); p.launchedWith(LINK, { kept: false });
    const got = vi.fn(); app(p).subscribe(got);
    await settled();
    expect(got.mock.calls).toEqual([[LINK, 'initial']]);
  });
  it('STORY-067 an older launch link never follows a newer tap', async () => {
    const p = phone(); p.launchedWith(LINK, { kept: false }); p.tap(OTHER, false);
    const got = vi.fn(); app(p).subscribe(got);
    await settled();
    expect(got.mock.calls).toEqual([[OTHER, 'native']]);
  });
});

describe('STORY-067 exactly once', () => {
  it('STORY-067 an event queued before the kept copy was read is not a second link', () => {
    const p = phone(); p.tap(LINK, false);
    const got = vi.fn(); app(p).subscribe(got);
    p.emit(LINK);
    expect(got).toHaveBeenCalledTimes(1);
  });
  it('STORY-067 the same link tapped again later is acted on again', () => {
    let t = 0;
    const p = phone(); p.tap(LINK, false);
    const got = vi.fn(); app(p, () => t).subscribe(got);
    t = ECHO_MS; p.tap(LINK);
    expect(got.mock.calls).toEqual([[LINK, 'native'], [LINK, 'event']]);
    p.tap(LINK);
    expect(got).toHaveBeenCalledTimes(3);
    expect(p.keptNatively()).toBeNull();
  });
  it('STORY-096 a remount, after a recreated activity too, never sees an old link again', () => {
    const p = phone();
    const early = app(p);
    const off = early.subscribe(vi.fn()); p.tap(LINK); off();
    p.recreateActivity(LINK);
    const remount = vi.fn(); early.subscribe(remount);
    expect(remount).not.toHaveBeenCalled();
  });
});

describe('STORY-067 nothing holds a link back', () => {
  it('STORY-067 a launch link that is never answered does not delay a tap', () => {
    const p = phone(); p.neverAnswersLaunch();
    const act = vi.fn(); const inbox = createLinkInbox(act);
    app(p).subscribe((url) => inbox.receive(url, 'event'));
    p.tap(LINK);
    inbox.bootDone();
    expect(act.mock.calls).toEqual([[LINK, 'event']]);
  });
  it('STORY-067 AppRoot does not wait for the launch link before boot is done, and takes links only from early-links.ts', () => {
    const src = readFileSync(new URL('../src/AppRoot.tsx', import.meta.url), 'utf8');
    expect(src).not.toContain('getInitialURL');
    expect(src).not.toContain("from 'expo-linking'");
    expect(src).toContain('subscribeLinks(');
  });
  it('STORY-067 a phone without the kept copy still gets events', () => {
    const p = phone();
    const early = createEarlyLinks();
    connectEarlyLinks(early, { ...p.linking, getLinkingURL: () => { throw new Error('no module'); }, clearInitialURL: () => { throw new Error('no module'); } });
    const got = vi.fn(); early.subscribe(got);
    p.tap(LINK);
    expect(got.mock.calls).toEqual([[LINK, 'event']]);
  });
});
