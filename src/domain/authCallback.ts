import type { WebBrowserAuthSessionResult } from 'expo-web-browser';

const OAUTH_ATTEMPT_PARAM = 'moyeogo_attempt';

export function createSocialAuthRedirectUrl(redirectUrl: string, attemptId: string) {
  const redirect = new URL(redirectUrl);
  redirect.searchParams.set(OAUTH_ATTEMPT_PARAM, attemptId);
  return redirect.toString();
}

export function parseAuthCallback(redirectUrl: string, url: string) {
  const redirect = new URL(redirectUrl);
  const callback = new URL(url);
  if (callback.protocol !== redirect.protocol || callback.host !== redirect.host ||
    callback.pathname !== redirect.pathname) return null;

  const attemptIds = callback.searchParams.getAll(OAUTH_ATTEMPT_PARAM);
  const fragment = new URLSearchParams(callback.hash.slice(1));
  // Old social callbacks must not fall through to the regular auth link flow.
  if (fragment.has(OAUTH_ATTEMPT_PARAM) || attemptIds.length > 1 || attemptIds[0] === '') return null;

  return {
    code: callback.searchParams.get('code'),
    error: callback.searchParams.get('error') || fragment.get('error'),
    attemptId: attemptIds[0] ?? null,
  };
}

export function matchesSocialAuthAttempt(callback: ReturnType<typeof parseAuthCallback>, attemptId: string) {
  return callback?.attemptId === attemptId && Boolean(callback.code || callback.error);
}

export async function waitForSocialAuthReturn({
  openBrowser, dismissBrowser, callbackUrl, redirectUrl, attemptId, signal, android, onWaitingForCallback,
}: {
  openBrowser: () => Promise<WebBrowserAuthSessionResult>;
  dismissBrowser: () => void;
  callbackUrl: Promise<string>;
  redirectUrl: string;
  attemptId: string;
  signal: AbortSignal;
  android: boolean;
  onWaitingForCallback: (cancel: () => void) => void;
}) {
  let waiting = true;
  let cancel = () => {};
  let abort = () => {};
  const stopped = new Promise<{ type: 'cancel' } | null>((resolve) => {
    cancel = () => resolve({ type: 'cancel' });
    abort = () => {
      resolve(null);
      dismissBrowser();
    };
  });
  signal.addEventListener('abort', abort);
  try {
    const linkedResult = callbackUrl.then((url) => ({ type: 'success' as const, url }));
    const browserResult = openBrowser().then((result) => {
      if (result.type === 'success') {
        if (matchesSocialAuthAttempt(parseAuthCallback(redirectUrl, result.url), attemptId)) return result;
      } else if (!android || result.type !== 'dismiss') {
        return result;
      }
      // Android reports dismiss when the app becomes active, before the deep link may arrive.
      if (waiting && !signal.aborted) onWaitingForCallback(cancel);
      return linkedResult;
    });
    return await Promise.race([browserResult, linkedResult, stopped]);
  } finally {
    waiting = false;
    signal.removeEventListener('abort', abort);
  }
}

export function createAuthCallbackHandler<T, Context = void>(
  redirectUrl: string,
  exchangeCode: (code: string, context: Context) => Promise<T>,
): (url: string, context: Context, attemptId?: string) => Promise<T> | null {
  const exchanges = new Map<string, Promise<T>>();

  return (url, context, attemptId) => {
    const callback = parseAuthCallback(redirectUrl, url);
    if (!callback?.code || callback.error || callback.attemptId !== (attemptId ?? null)) return null;
    const { code } = callback;

    const existing = exchanges.get(code);
    if (existing) return existing;

    // Linking and the browser can both deliver the same single-use code.
    const exchange = exchangeCode(code, context);
    exchanges.set(code, exchange);
    return exchange;
  };
}
