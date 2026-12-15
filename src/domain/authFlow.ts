export const AUTH_REQUEST_TIMEOUT_MS = 30_000;
export const AUTH_BROWSER_TIMEOUT_MS = 120_000;

export class AuthTimeoutError extends Error {}

type AuthStage = 'url' | 'browser' | 'exchange' | 'profile';
export type AuthOutcome = 'success' | 'cancelled' | 'failed' | 'timeout';
type AuthBrowserResult = 'success' | 'cancel' | 'dismiss' | 'opened' | 'locked' | 'other';
type AuthCallbackSource = 'browser' | 'linking';

export type AuthDiagnostic = Readonly<{
  stage: AuthStage;
  status: 'pending' | AuthOutcome;
  startedAt: number;
  elapsedMs: number;
  browserResult: AuthBrowserResult | null;
  callbackSource: AuthCallbackSource | null;
}>;

export type AuthReturnEvent =
  | { type: 'browser-result'; result: AuthBrowserResult }
  | { type: 'callback-received'; source: AuthCallbackSource };
type AuthDiagnosticEvent = AuthReturnEvent | { type: 'settled'; status: AuthOutcome };

export function authFailureStatus(error: unknown): 'failed' | 'timeout' {
  return error instanceof AuthTimeoutError ? 'timeout' : 'failed';
}

export class AuthDiagnostics {
  private current: AuthDiagnostic | null = null;
  private activeStep: ((event: AuthDiagnosticEvent) => void) | null = null;
  private readonly publish: (diagnostic: AuthDiagnostic | null) => void;

  constructor(publish: (diagnostic: AuthDiagnostic | null) => void) {
    this.publish = publish;
  }

  start(stage: AuthStage) {
    const previous = this.current;
    const keepReturn = stage === 'exchange' || (stage === 'profile' &&
      (previous?.stage === 'profile' || (previous?.stage === 'exchange' && previous.status === 'success')));
    let diagnostic: AuthDiagnostic = {
      stage,
      status: 'pending',
      startedAt: Date.now(),
      elapsedMs: 0,
      browserResult: keepReturn ? previous?.browserResult ?? null : null,
      callbackSource: keepReturn ? previous?.callbackSource ?? null : null,
    };
    const report = (event: AuthDiagnosticEvent) => {
      if (this.activeStep !== report || diagnostic.status !== 'pending') return;
      const elapsedMs = Math.max(diagnostic.elapsedMs, Date.now() - diagnostic.startedAt);
      diagnostic = {
        ...diagnostic,
        elapsedMs,
        status: event.type === 'settled' ? event.status : diagnostic.status,
        browserResult: event.type === 'browser-result' ? event.result : diagnostic.browserResult,
        callbackSource: event.type === 'callback-received' ? event.source : diagnostic.callbackSource,
      };
      this.current = diagnostic;
      this.publish(diagnostic);
    };
    this.activeStep = report;
    this.current = diagnostic;
    this.publish(diagnostic);
    return report;
  }

  clear() {
    if (!this.current) return;
    this.current = null;
    this.activeStep = null;
    this.publish(null);
  }
}

export class AuthAttempt {
  private controller = new AbortController();

  cancel() {
    this.controller.abort();
  }

  wait<T>(run: (signal: AbortSignal, deadline: number) => PromiseLike<T>, timeoutMs = AUTH_REQUEST_TIMEOUT_MS): Promise<T> {
    const attempt = this.controller.signal;
    const request = new AbortController();
    const deadline = Date.now() + timeoutMs;

    return new Promise<T>((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        attempt.removeEventListener('abort', cancel);
      };
      const fail = (error: unknown) => {
        cleanup();
        reject(error);
      };
      const stop = (error: Error) => {
        request.abort();
        fail(error);
      };
      const cancel = () => stop(new Error('Auth attempt cancelled'));
      const timeout = () => stop(new AuthTimeoutError());
      const timer = setTimeout(timeout, timeoutMs);

      if (attempt.aborted) {
        cancel();
        return;
      }
      attempt.addEventListener('abort', cancel);
      void Promise.resolve().then(() => {
        if (request.signal.aborted) throw new Error('Auth attempt cancelled');
        return run(request.signal, deadline);
      }).then((value) => {
        if (request.signal.aborted) return;
        // The timeout callback may have been suspended while the browser was open.
        if (Date.now() >= deadline) {
          timeout();
          return;
        }
        cleanup();
        resolve(value);
      }, (error: unknown) => {
        if (request.signal.aborted) return;
        if (Date.now() >= deadline) timeout();
        else fail(error);
      });
    });
  }
}
