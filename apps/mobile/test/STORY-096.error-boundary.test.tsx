// STORY-096 AC4 (mobile, S5-0b): an error thrown while drawing reaches the error boundary: the person sees a generic message and the log gets a code only.
// Components under test: apps/mobile/src/ErrorBoundary.tsx exporting
//   ErrorBoundary (class)  props { children, log?: (event: string, fields?: unknown) => void }  (default: the logger of @fhr/core)
//     static getDerivedStateFromError(error) -> { failed: true }      componentDidCatch(error, info): ONE call log('render_failed', { errorCode }) with the code of packages/core/src/error-code.ts
//     render(): children while not failed; when failed <ErrorFallback onRetry={...} />, where onRetry puts the boundary back to { failed: false }
//   ErrorFallback  props { onRetry }  testID error-boundary (the message) and error-retry (the "Try again" button)
// It is tested without a DOM: the class is driven the way React drives it (no browser in this suite), the fallback is rendered to a string. The browser behaviour is in the Maestro flow of android-qa.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ErrorBoundary, ErrorFallback } = await import('../src/ErrorBoundary.tsx');

const SECRET = 'Hemoglobin 13.2 g/dL for Test Patient A';
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const failed = (log = vi.fn()) => {
  const b = new ErrorBoundary({ children: null, log });
  const err = Object.assign(new Error(SECRET), { code: undefined });
  b.state = ErrorBoundary.getDerivedStateFromError(err);
  b.componentDidCatch(err, { componentStack: `\n    at Row (Test Patient A ${SECRET})` });
  return { b, log };
};

describe('STORY-096 AC4 what the person sees', () => {
  it('STORY-096 AC4 an error with record data in its message gives the generic message and a way to try again, and none of the error', () => {
    const { b } = failed();
    const html = render(b.render() as React.ReactElement);
    expect(html).toMatch(/data-testid="error-boundary"[^>]*>(?:<[^>]*>)*[^<]*Something went wrong/);
    expect(html).toContain('Please try again');
    expect(html).toMatch(/data-testid="error-retry"[^>]*>(?:<[^>]*>)*[^<]*Try again/);
    expect(html).not.toMatch(/Hemoglobin|Patient|13\.2|\bError\b|stack|at Row|undefined|null/);
  });
  it('STORY-096 AC4 the fallback shows the same text whatever the error was (it takes no error as a prop)', () => {
    expect(render(<ErrorFallback onRetry={() => {}} />)).toBe(render((failed().b.render() as React.ReactElement)));
  });
  it('STORY-096 AC4 while nothing has failed the children are drawn as they are', () => {
    const b = new ErrorBoundary({ children: <p data-testid="child">hello</p>, log: vi.fn() });
    b.state = { failed: false };
    expect(render(b.render() as React.ReactElement)).toContain('data-testid="child"');
  });
  it('STORY-096 AC4 "Try again" puts the boundary back to drawing its children', () => {
    const { b } = failed();
    const setState = vi.fn(); b.setState = setState as never;
    (b.render() as React.ReactElement<{ onRetry: () => void }>).props.onRetry();
    expect(setState).toHaveBeenCalledWith({ failed: false });
  });
  it('STORY-096 AC4 getDerivedStateFromError returns only the flag: the error is not kept in state', () => {
    expect(ErrorBoundary.getDerivedStateFromError(new Error(SECRET))).toEqual({ failed: true });
  });
});

describe('STORY-096 AC4 what is logged: one code, nothing else', () => {
  it('STORY-096 AC4 exactly one log call, with the event render_failed and the code render_error', () => {
    const { log } = failed();
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('render_failed', { errorCode: 'render_error' });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/Hemoglobin|Patient|13\.2|at Row/);
  });
  it('STORY-096 AC4 a code of ours on the error is kept (and only that)', () => {
    const log = vi.fn(); const b = new ErrorBoundary({ children: null, log });
    b.componentDidCatch(Object.assign(new Error(SECRET), { code: 'rate_limited' }), { componentStack: SECRET });
    expect(log).toHaveBeenCalledWith('render_failed', { errorCode: 'rate_limited' });
  });
  it('STORY-096 AC4 the boundary never prints: no console call, whatever the error; a logger that throws does not break the fallback', () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug', 'trace'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const b = new ErrorBoundary({ children: null, log: () => { throw new Error(SECRET); } });
    expect(() => b.componentDidCatch(new Error(SECRET), { componentStack: SECRET })).not.toThrow();
    failed();
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
  it('STORY-096 AC4 an error that is not an Error (a thrown string with data, null) is handled the same', () => {
    for (const thrown of [SECRET, null, undefined, { message: SECRET }]) {
      const log = vi.fn(); const b = new ErrorBoundary({ children: null, log });
      expect(() => b.componentDidCatch(thrown as never, { componentStack: '' })).not.toThrow();
      expect(log).toHaveBeenCalledWith('render_failed', { errorCode: 'render_error' });
    }
  });
});
