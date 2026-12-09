export function parseAuthCallback(redirectUrl: string, url: string) {
  const redirect = new URL(redirectUrl);
  const callback = new URL(url);
  if (callback.protocol !== redirect.protocol || callback.host !== redirect.host ||
    callback.pathname !== redirect.pathname) return null;

  return {
    code: callback.searchParams.get('code'),
    attemptId: new URLSearchParams(callback.hash.slice(1)).get('moyeogo_attempt'),
  };
}

export function createAuthCallbackHandler<T, Context = void>(
  redirectUrl: string,
  exchangeCode: (code: string, context: Context) => Promise<T>,
): (url: string, context: Context, attemptId?: string) => Promise<T> | null {
  const exchanges = new Map<string, Promise<T>>();

  return (url, context, attemptId) => {
    const callback = parseAuthCallback(redirectUrl, url);
    if (!callback?.code || (attemptId !== undefined && callback.attemptId !== attemptId)) return null;
    const { code } = callback;

    const existing = exchanges.get(code);
    if (existing) return existing;

    // Linking and the browser can both deliver the same single-use code.
    const exchange = exchangeCode(code, context);
    exchanges.set(code, exchange);
    return exchange;
  };
}
