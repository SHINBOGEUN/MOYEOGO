export const AUTH_REQUEST_TIMEOUT_MS = 30_000;
export const AUTH_BROWSER_TIMEOUT_MS = 120_000;

export class AuthTimeoutError extends Error {}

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
