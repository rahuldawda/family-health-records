import { Component, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { appErrorCode, logRenderFailure } from '@fhr/core';
import { Body, Button, ScaleProvider, Screen, Title } from './kit.tsx';

// The look of the app (Standard or Calm) lives in AppRoot, below this boundary; AppRoot tells it here so the error screen has the sizes of the look the person chose (design review of S5-0b).
let scale: 'standard' | 'calm' = 'standard';
export const setErrorScale = (s: 'standard' | 'calm'): void => { scale = s; };

/** The screen after an error while drawing (STORY-096 AC4): one generic sentence, one code, a way to try again. It takes no error: nothing of the error can reach the screen. */
export function ErrorFallback({ onRetry, code = 'render_error' }: { onRetry: () => void; code?: string }) {
  const { t } = useTranslation();
  return (
    <ScaleProvider scale={scale}>
      <Screen footer={<Button kind="primary" testID="error-retry" onPress={onRetry} label={t('common.tryAgain')} />}>
        <Title testID="error-boundary">{t('common.errorBoundary')}</Title>
        {/* One element, one line for TalkBack: the test id is on the whole text, "Reference code: <code>" (an inner Text would collapse into this one on Android and lose its id). */}
        <Body testID="error-code" muted>{t('common.errorCodeLabel')} {code}</Body>
      </Screen>
    </ScaleProvider>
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
  override render(): ReactNode {
    return this.state.failed ? <ErrorFallback code={this.code} onRetry={() => { this.setState({ failed: false }); }} /> : this.props.children;
  }
}
