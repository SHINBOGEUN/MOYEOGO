export function createAuthCallbackHandler(
  redirectUrl: string,
  exchangeCode: (code: string) => Promise<void>,
): (url: string) => Promise<void> | null {
  const redirect = new URL(redirectUrl);
  const exchanges = new Map<string, Promise<void>>();

  return (url) => {
    const callback = new URL(url);
    if (callback.protocol !== redirect.protocol || callback.host !== redirect.host ||
      callback.pathname !== redirect.pathname) {
      return null;
    }

    const code = callback.searchParams.get('code');
    if (!code) return null;

    const existing = exchanges.get(code);
    if (existing) return existing;

    // Linking and the browser can both deliver the same single-use code.
    const exchange = exchangeCode(code);
    exchanges.set(code, exchange);
    return exchange;
  };
}
