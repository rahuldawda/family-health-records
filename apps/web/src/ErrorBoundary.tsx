import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { appErrorCode, logRenderFailure } from '@fhr/core';
import { PageTitle } from './Heading.tsx';
import { PageHead } from './look/PageTop.tsx';

/** The screen after an error while drawing (STORY-096 AC4): one generic sentence, one code, a way to try again. It takes no error: nothing of the error can reach the screen. */
export function ErrorFallback({ onRetry, code = 'render_error' }: { onRetry: () => void; code?: string }) {
  const { t } = useTranslation();
  return (
    <main className="page">
      <PageHead><PageTitle testId="error-boundary">{t('common.errorBoundary')}</PageTitle></PageHead>
      <p className="note"><span>{t('common.errorCodeLabel')}</span> <span data-testid="error-code">{code}</span></p>
      <button type="button" className="btn btn-primary" data-testid="error-retry" onClick={onRetry}>{t('common.tryAgain')}</button>
    </main>
  );
}

export interface ErrorBoundaryProps { children: ReactNode; log?: (event: string, fields?: unknown) => void }

/** The outermost element of the app. The error is not kept in state, and nothing is printed: the log gets the code only (never the message, name, stack or component stack). */
export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  override state = { failed: false };
  private code = 'render_error';
  private mounted = false;
  override componentDidMount(): void { this.mounted = true; }
  override componentWillUnmount(): void { this.mounted = false; }
  static getDerivedStateFromError(_error: unknown): { failed: boolean } { return { failed: true }; }
  override componentDidCatch(error: unknown, _info?: unknown): void {
    try {
      this.code = appErrorCode(error);
      if (this.props.log) this.props.log('render_failed', { errorCode: this.code }); else logRenderFailure(error);
    } catch { /* a failing logger never breaks the fallback */ }
    // The fallback was drawn before the code was read: draw it again with the code (only on a mounted boundary).
    if (this.mounted) this.setState({ failed: true });
  }
  /** "Try again": draw the children again, and give the screen a place to start (the page's own h1) so keyboard and screen-reader users are not left on the body. */
  private retry(): void {
    this.setState({ failed: false });
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { if (document.activeElement === document.body) document.querySelector<HTMLElement>('main h1')?.focus(); });
  }
  override render(): ReactNode {
    return this.state.failed ? <ErrorFallback code={this.code} onRetry={() => { this.retry(); }} /> : this.props.children;
  }
}
