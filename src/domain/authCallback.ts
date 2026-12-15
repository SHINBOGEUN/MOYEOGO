import type { WebBrowserAuthSessionResult } from 'expo-web-browser';
import { authFailureStatus, type AuthOutcome, type AuthReturnEvent } from './authFlow.ts';

const LEGACY_OAUTH_ATTEMPT_PARAM = 'moyeogo_attempt';

export function parseAuthCallback(redirectUrl: string, url: string) {
  const redirect = new URL(redirectUrl);
  let callback: URL;
  try {
    callback = new URL(url);
  } catch {
    return null;
  }
  if (callback.protocol !== redirect.protocol || callback.host !== redirect.host ||
    callback.pathname !== redirect.pathname || callback.username || callback.password) return null;

  const fragment = new URLSearchParams(callback.hash.slice(1));
  // Old social callbacks must not fall through to the regular auth link flow.
  if (callback.searchParams.has(LEGACY_OAUTH_ATTEMPT_PARAM) || fragment.has(LEGACY_OAUTH_ATTEMPT_PARAM)) return null;

  return {
    code: callback.searchParams.get('code'),
    error: callback.searchParams.get('error') || fragment.get('error'),
  };
}

function browserResultType(type: unknown) {
  switch (type) {
    case 'success':
    case 'cancel':
    case 'dismiss':
    case 'opened':
    case 'locked': return type;
    default: return 'other';
  }
}

export async function waitForSocialAuthReturn({
  openBrowser, dismissBrowser, subscribeToCallback, redirectUrl, hasExchange, signal, android, onWaitingForCallback, onReturnEvent,
}: {
  openBrowser: () => Promise<WebBrowserAuthSessionResult>;
  dismissBrowser: () => void;
  subscribeToCallback: (receive: (url: string) => void) => () => void;
  redirectUrl: string;
  hasExchange: (code: string) => boolean;
  signal: AbortSignal;
  android: boolean;
  onWaitingForCallback: (cancel: () => void) => void;
  onReturnEvent?: (event: AuthReturnEvent) => void;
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
  const acceptsUrl = (url: string) => {
    const callback = parseAuthCallback(redirectUrl, url);
    return callback && (callback.code ? !hasExchange(callback.code) : Boolean(callback.error));
  };
  let unsubscribe = () => {};
  try {
    let linked: { type: 'success'; url: string } | undefined;
    const linkedResult = new Promise<{ type: 'success'; url: string }>((resolve) => {
      unsubscribe = subscribeToCallback((url) => {
        if (!waiting || signal.aborted || linked || !acceptsUrl(url)) return;
        linked = { type: 'success', url };
        resolve(linked);
      });
    });
    const browserResult = openBrowser().then(async (result) => {
      if (!waiting || signal.aborted) return null;
      onReturnEvent?.({ type: 'browser-result', result: browserResultType(result.type) });
      if (result.type === 'success') {
        if (acceptsUrl(result.url)) return result;
      } else if (!android || result.type !== 'dismiss') {
        // Give a Linking callback already queued in this turn a chance to settle.
        await Promise.resolve();
        return linked ?? result;
      }
      if (linked) return linked;
      // Android reports dismiss when the app becomes active, before the deep link may arrive.
      if (waiting && !signal.aborted) onWaitingForCallback(cancel);
      return linkedResult;
    });
    const result = await Promise.race([linkedResult, browserResult, stopped]);
    if (result?.type === 'success' && !signal.aborted) {
      onReturnEvent?.({ type: 'callback-received', source: result === linked ? 'linking' : 'browser' });
    }
    return result;
  } finally {
    waiting = false;
    unsubscribe();
    signal.removeEventListener('abort', abort);
  }
}

export function createAuthCallbackHandler<T, Context = void>(
  redirectUrl: string,
  exchangeCode: (code: string, context: Context) => Promise<T>,
) {
  const exchanges = new Map<string, Promise<T>>();

  const handleCallback = (url: string, context: Context, onExchange?: (status: 'pending' | AuthOutcome) => void) => {
    const callback = parseAuthCallback(redirectUrl, url);
    if (!callback?.code || callback.error) return null;
    const { code } = callback;

    const existing = exchanges.get(code);
    if (existing) return existing;

    // Linking and the browser can both deliver the same single-use code.
    onExchange?.('pending');
    const exchange = exchangeCode(code, context);
    exchanges.set(code, exchange);
    if (onExchange) void exchange.then(
      (result) => onExchange(result == null ? 'failed' : 'success'),
      (error: unknown) => onExchange(authFailureStatus(error)),
    );
    return exchange;
  };

  return Object.assign(handleCallback, { hasExchange: (code: string) => exchanges.has(code) });
}
