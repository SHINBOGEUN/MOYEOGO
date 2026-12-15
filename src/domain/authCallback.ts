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

export type SocialProvider = 'google' | 'kakao';
export type PendingSocialAuth = Readonly<{ provider: SocialProvider; flowId: string; startedAt: number }>;
type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const PENDING_SOCIAL_AUTH_KEY = 'moyeogo-pending-social-auth';
// Supabase keeps the OAuth flow state for a few minutes; older callbacks are stale.
export const PENDING_SOCIAL_AUTH_MAX_AGE_MS = 10 * 60_000;

/**
 * Remembers the in-flight social login (provider and PKCE flow id, never the verifier)
 * so a callback that cold-starts the app after process death can finish it exactly once.
 */
export function createPendingSocialAuthStore(storage: KeyValueStorage | null | undefined, now: () => number = Date.now) {
  const read = (): PendingSocialAuth | null => {
    try {
      const value: unknown = JSON.parse(storage?.getItem(PENDING_SOCIAL_AUTH_KEY) ?? 'null');
      if (!value || typeof value !== 'object') return null;
      const { provider, flowId, startedAt } = value as Record<string, unknown>;
      if ((provider !== 'google' && provider !== 'kakao') || typeof flowId !== 'string' || !flowId ||
        typeof startedAt !== 'number') return null;
      return { provider, flowId, startedAt };
    } catch {
      return null;
    }
  };
  const remove = () => {
    try { storage?.removeItem(PENDING_SOCIAL_AUTH_KEY); } catch { /* Nothing left to restore. */ }
  };
  return {
    save(provider: SocialProvider, flowId: string) {
      try {
        storage?.setItem(PENDING_SOCIAL_AUTH_KEY, JSON.stringify({ provider, flowId, startedAt: now() }));
      } catch { /* Without storage only the in-process return path is available. */ }
    },
    /** Forgets the attempt once it settled in this process, unless a newer attempt replaced it. */
    clear(flowId: string) {
      if (read()?.flowId === flowId) remove();
    },
    /** Returns a fresh pending attempt and forgets it, so one callback can claim it only once. */
    take(): PendingSocialAuth | null {
      const pending = read();
      remove();
      if (!pending) return null;
      const age = now() - pending.startedAt;
      return age >= 0 && age <= PENDING_SOCIAL_AUTH_MAX_AGE_MS ? pending : null;
    },
  };
}

export type RestoredSocialAuthOutcome = 'success' | 'provider-error' | 'verifier-missing' | 'failed' | 'timeout';

function isPkceVerifierMissing(error: unknown) {
  if (!error || typeof error !== 'object') return false;
  const { name, code } = error as { name?: unknown; code?: unknown };
  return name === 'AuthPKCECodeVerifierMissingError' || code === 'pkce_code_verifier_not_found';
}

/** Finishes a social login whose callback arrived after the app process restarted. */
export async function completeRestoredSocialAuth<T>(
  redirectUrl: string,
  url: string,
  exchange: (url: string) => Promise<T> | null,
): Promise<RestoredSocialAuthOutcome> {
  const callback = parseAuthCallback(redirectUrl, url);
  if (!callback || callback.error || !callback.code) return 'provider-error';
  try {
    const result = await exchange(url);
    return result == null ? 'failed' : 'success';
  } catch (error) {
    if (isPkceVerifierMissing(error)) return 'verifier-missing';
    return authFailureStatus(error);
  }
}

export function restoredSocialAuthMessage(provider: SocialProvider, outcome: RestoredSocialAuthOutcome) {
  const name = provider === 'google' ? 'Google' : '카카오';
  const retry = '로그인 버튼을 눌러 다시 시도해 주세요.';
  switch (outcome) {
    case 'success': return '';
    case 'provider-error': return `${name}에서 로그인을 완료하지 못했어요. ${retry}`;
    case 'verifier-missing': return `${name} 로그인 중에 앱이 다시 시작되어 로그인 정보를 이어받지 못했어요. ${retry}`;
    case 'timeout': return `${name} 로그인에 문제가 생겼어요. 인증 코드를 확인하는 시간이 초과됐어요. ${retry}`;
    default: return `${name} 로그인에 문제가 생겼어요. 인증 코드를 확인하지 못했어요. ${retry}`;
  }
}
