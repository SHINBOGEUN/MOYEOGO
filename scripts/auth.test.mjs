import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { createClient } from '@supabase/supabase-js';
import { getSignupPasswordError, getSignupPasswordRequirements } from '../src/domain/passwordPolicy.ts';
import { hasVerifiedEmailForApp, isDuplicateSignupResponse } from '../src/domain/authSignup.ts';
import {
  PENDING_SOCIAL_AUTH_KEY,
  PENDING_SOCIAL_AUTH_MAX_AGE_MS,
  completeRestoredSocialAuth,
  createAuthCallbackHandler,
  createPendingSocialAuthStore,
  parseAuthCallback,
  restoredSocialAuthMessage,
  waitForSocialAuthReturn,
} from '../src/domain/authCallback.ts';
import { AUTH_BROWSER_TIMEOUT_MS, AUTH_REQUEST_TIMEOUT_MS, AuthAttempt, AuthDiagnostics, AuthTimeoutError, authFailureStatus } from '../src/domain/authFlow.ts';

test('signup password requires eight characters, an uppercase letter, and a supported symbol', () => {
  assert.deepEqual(getSignupPasswordRequirements('Abcdefg!').map(({ met }) => met), [true, true, true]);
  assert.deepEqual(getSignupPasswordRequirements('Abc!234').map(({ met }) => met), [false, true, true]);
  assert.deepEqual(getSignupPasswordRequirements('abcdefg!').map(({ met }) => met), [true, false, true]);
  assert.deepEqual(getSignupPasswordRequirements('Abcdefgh').map(({ met }) => met), [true, true, false]);
});

test('signup rejects mismatched password confirmation and accepts matching valid values', () => {
  assert.equal(getSignupPasswordError('Abcdefg!', 'Abcdefg?'), '비밀번호 확인이 일치하지 않아요.');
  assert.equal(getSignupPasswordError('Abcdefg!', 'Abcdefg!'), null);
});

test('signup identifies Supabase obfuscated responses for existing accounts', () => {
  assert.equal(isDuplicateSignupResponse({ identities: [] }), true);
  assert.equal(isDuplicateSignupResponse({ identities: [{ provider: 'email' }] }), false);
  assert.equal(isDuplicateSignupResponse({}), false);
  assert.equal(isDuplicateSignupResponse(null), false);
});

test('only an email-confirmed account can enter the app', () => {
  assert.equal(hasVerifiedEmailForApp({ email: 'user@example.com', email_confirmed_at: '2026-10-11T00:00:00Z' }), true);
  assert.equal(hasVerifiedEmailForApp({ email: 'user@example.com', email_confirmed_at: null }), false);
  assert.equal(hasVerifiedEmailForApp({ email: null }), true);
  assert.equal(hasVerifiedEmailForApp(null), false);
});

test('OAuth exchanges only a code from the app callback', async () => {
  const codes = [];
  const handleCallback = createAuthCallbackHandler('moyeogo://auth/callback', async (code) => { codes.push(code); });

  assert.equal(handleCallback('moyeogo://auth/other?code=test-code'), null);
  assert.equal(handleCallback('moyeogo://other/callback?code=test-code'), null);
  assert.equal(handleCallback('https://auth/callback?code=test-code'), null);
  assert.equal(handleCallback('moyeogo://auth/callback?error=access_denied'), null);
  assert.deepEqual(codes, []);

  await handleCallback('moyeogo://auth/callback?code=test-code');
  assert.deepEqual(codes, ['test-code']);
});

test('duplicate OAuth callbacks wait for the same exchange and receive its failure', async () => {
  const codes = [];
  const failure = new Error('exchange failed');
  const handleCallback = createAuthCallbackHandler('moyeogo://auth/callback', async (code) => {
    codes.push(code);
    if (code === 'first-code') throw failure;
  });

  const linking = handleCallback('moyeogo://auth/callback?code=first-code');
  const browser = handleCallback('moyeogo://auth/callback?code=first-code');

  assert.equal(browser, linking);
  await Promise.all([assert.rejects(linking, failure), assert.rejects(browser, failure)]);
  await handleCallback('moyeogo://auth/callback?code=next-code');
  assert.deepEqual(codes, ['first-code', 'next-code']);
});

test('인증 요청이 시간 초과되면 중단하고 다음 시도는 새 응답으로 완료합니다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const first = new AuthAttempt();
  const oldReply = Promise.withResolvers();
  let firstSignal;
  const delivered = [];
  const initial = first.wait((signal) => {
    firstSignal = signal;
    return oldReply.promise;
  }, 30_000).then((value) => delivered.push(value));
  const timedOut = assert.rejects(initial, AuthTimeoutError);
  await Promise.resolve();
  t.mock.timers.tick(30_000);
  await timedOut;
  assert.equal(firstSignal.aborted, true);

  const retry = new AuthAttempt();
  const newReply = Promise.withResolvers();
  const current = retry.wait(() => newReply.promise).then((value) => delivered.push(value));
  oldReply.resolve('오래된 응답');
  await oldReply.promise;
  assert.deepEqual(delivered, []);
  newReply.resolve('새 응답');
  await current;
  assert.deepEqual(delivered, ['새 응답']);
});

test('브라우저에서 돌아온 시각이 제한을 넘기면 지연된 타이머보다 먼저 만료를 확인합니다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const attempt = new AuthAttempt();
  const reply = Promise.withResolvers();
  const completed = attempt.wait(() => reply.promise, 120_000);
  const timedOut = assert.rejects(completed, AuthTimeoutError);
  await Promise.resolve();
  t.mock.timers.setTime(Date.now() + 120_001);
  reply.resolve('늦은 브라우저 응답');
  await timedOut;
});

test('정리된 인증 시도는 대기를 해제하고 나중에 도착한 응답을 무시합니다', async () => {
  const attempt = new AuthAttempt();
  const reply = Promise.withResolvers();
  const completed = attempt.wait(() => reply.promise);
  await Promise.resolve();
  attempt.cancel();
  reply.resolve('이전 응답');
  await assert.rejects(completed, /Auth attempt cancelled/);
});

const socialRedirects = ['exp://192.0.2.10:8081/--/auth/callback', 'moyeogo://auth/callback'];

function socialBrowserFixture({ android = true, redirectUrl = 'moyeogo://auth/callback', code = 'current-code', hasExchange = () => false, onReturnEvent } = {}) {
  const url = `${redirectUrl}?code=${code}`;
  const browser = Promise.withResolvers();
  let receiveLink;
  const linked = { resolve: (url) => receiveLink?.(url) };
  const waiting = Promise.withResolvers();
  let dismissCount = 0;
  const attempt = new AuthAttempt();
  const result = attempt.wait((signal) => waitForSocialAuthReturn({
    openBrowser: () => browser.promise,
    dismissBrowser: () => { dismissCount += 1; },
    subscribeToCallback: (receive) => {
      receiveLink = receive;
      return () => { receiveLink = undefined; };
    },
    redirectUrl,
    hasExchange,
    signal,
    android,
    onWaitingForCallback: waiting.resolve,
    onReturnEvent,
  }), AUTH_BROWSER_TIMEOUT_MS);
  return { attempt, result, browser, linked, waiting, url, get dismissCount() { return dismissCount; } };
}

test('Expo Go와 설치형 앱의 브라우저 success URL에서 식별자 없이 코드를 교환합니다', async () => {
  for (const redirectUrl of socialRedirects) {
    const { result, browser, url } = socialBrowserFixture({ redirectUrl });
    const codes = [];
    const handleCallback = createAuthCallbackHandler(redirectUrl, async (code) => { codes.push(code); });
    browser.resolve({ type: 'success', url });
    assert.deepEqual(await result, { type: 'success', url });
    await handleCallback((await result).url);
    assert.deepEqual(codes, ['current-code']);
  }
});

test('Android 앱 복귀 후 750ms가 지나도 현재 시도의 딥 링크로 로그인을 완료합니다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const { result, browser, linked, waiting, url } = socialBrowserFixture();
  browser.resolve({ type: 'dismiss' });
  await waiting.promise;
  t.mock.timers.tick(5_000);
  linked.resolve(url);
  assert.deepEqual(await result, { type: 'success', url });
});

test('Android에서 앱의 로그인 취소를 누르면 늦은 복귀를 무시하고 다시 시도할 수 있습니다', async () => {
  const first = socialBrowserFixture();
  first.browser.resolve({ type: 'dismiss' });
  const cancel = await first.waiting.promise;
  cancel();
  assert.deepEqual(await first.result, { type: 'cancel' });

  const retry = socialBrowserFixture({ code: 'retry-code' });
  first.linked.resolve(first.url);
  retry.browser.resolve({ type: 'success', url: `${first.url}&moyeogo_attempt=old` });
  await retry.waiting.promise;
  retry.linked.resolve(retry.url);
  assert.deepEqual(await retry.result, { type: 'success', url: retry.url });
});

test('종료된 시도의 늦은 브라우저 응답은 재시도에 전달되지 않습니다', async () => {
  const snapshots = [];
  const diagnostics = new AuthDiagnostics((diagnostic) => snapshots.push(diagnostic));
  const reportFirst = diagnostics.start('browser');
  const first = socialBrowserFixture({ onReturnEvent: reportFirst });
  await Promise.resolve();
  first.attempt.cancel();
  await assert.rejects(first.result, /Auth attempt cancelled/);
  reportFirst({ type: 'settled', status: 'cancelled' });

  const reportRetry = diagnostics.start('browser');
  const retry = socialBrowserFixture({ code: 'retry-code', onReturnEvent: reportRetry });
  first.browser.resolve({ type: 'success', url: first.url });
  reportFirst({ type: 'callback-received', source: 'linking' });
  retry.browser.resolve({ type: 'success', url: retry.url });
  assert.deepEqual(await retry.result, { type: 'success', url: retry.url });
  assert.deepEqual(snapshots.map(({ status, browserResult, callbackSource }) => [status, browserResult, callbackSource]), [
    ['pending', null, null], ['cancelled', null, null], ['pending', null, null],
    ['pending', 'success', null], ['pending', 'success', 'browser'],
  ]);
});

test('교환에 사용한 이전 코드가 두 경로에서 늦게 도착해도 재시도의 새 링크를 기다립니다', async () => {
  const redirect = 'moyeogo://auth/callback';
  const usedUrl = `${redirect}?code=used-code`;
  const codes = [];
  const handleCallback = createAuthCallbackHandler(redirect, async (code) => {
    codes.push(code);
  });
  await handleCallback(usedUrl);

  const retry = socialBrowserFixture({ code: 'retry-code', hasExchange: handleCallback.hasExchange });
  retry.browser.resolve({ type: 'success', url: usedUrl });
  await retry.waiting.promise;
  retry.linked.resolve(usedUrl);
  retry.linked.resolve(retry.url);
  const result = await retry.result;
  assert.deepEqual(result, { type: 'success', url: retry.url });
  await handleCallback(result.url);
  assert.deepEqual(codes, ['used-code', 'retry-code']);
});

test('Android 앱 복귀 후 콜백이 없으면 120초 제한에서 기다림을 종료합니다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  let diagnostic;
  const diagnostics = new AuthDiagnostics((current) => { diagnostic = current; });
  const report = diagnostics.start('browser');
  const fixture = socialBrowserFixture({ onReturnEvent: report });
  const timedOut = assert.rejects(fixture.result, (error) => {
    assert.ok(error instanceof AuthTimeoutError);
    report({ type: 'settled', status: authFailureStatus(error) });
    return true;
  });
  fixture.browser.resolve({ type: 'dismiss' });
  await fixture.waiting.promise;
  t.mock.timers.tick(AUTH_BROWSER_TIMEOUT_MS);
  await timedOut;
  fixture.linked.resolve(fixture.url);
  assert.equal(fixture.dismissCount, 1);
  assert.equal(diagnostic.stage, 'browser');
  assert.equal(diagnostic.status, 'timeout');
  assert.equal(diagnostic.elapsedMs, AUTH_BROWSER_TIMEOUT_MS);
  assert.equal(diagnostic.browserResult, 'dismiss');
  assert.equal(diagnostic.callbackSource, null);
});

test('브라우저의 명시적인 취소와 iOS 닫기는 즉시 처리합니다', async () => {
  for (const [android, type] of [[true, 'cancel'], [false, 'cancel'], [false, 'dismiss']]) {
    const { result, browser } = socialBrowserFixture({ android });
    browser.resolve({ type });
    assert.deepEqual(await result, { type });
  }
});

test('dismiss와 cancel은 같은 복귀 시점에 수신한 Linking 콜백을 사용합니다', async () => {
  for (const redirectUrl of socialRedirects) {
    for (const android of [true, false]) {
      for (const type of ['dismiss', 'cancel']) {
        const { result, browser, linked, url } = socialBrowserFixture({ android, redirectUrl });
        await Promise.resolve();
        browser.resolve({ type });
        linked.resolve(url);
        assert.deepEqual(await result, { type: 'success', url });
      }
    }
  }
});

test('설치된 Supabase SDK가 PKCE를 유지하고 두 앱 환경의 복귀 주소를 그대로 전달합니다', async () => {
  const client = createClient('https://example.supabase.co', 'test-key', {
    auth: { flowType: 'pkce', autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  for (const redirectTo of socialRedirects) {
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true },
    });

    assert.equal(error, null);
    assert.ok(data.flowId);
    const authorizeUrl = new URL(data.url);
    assert.ok(authorizeUrl.searchParams.get('code_challenge'));
    assert.equal(authorizeUrl.searchParams.get('redirect_to'), redirectTo);
  }
});

test('앱은 Google·Kakao 코드 교환의 세션을 인증 이벤트 순서와 무관하게 적용합니다', async (t) => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const handler = app.match(/^  const signInWithSocial = (async [\s\S]*?^  \});$/m)?.[1];
  const listener = app.match(/client.auth.onAuthStateChange\((\(event, session\) => \{[\s\S]*?^    \})\);/m)?.[1];
  assert.ok(handler);
  assert.ok(listener);
  const createSignIn = `${stripTypeScriptTypes(`const signIn = ${handler};`)}\nreturn signIn;`;

  for (const [provider, eventOrder] of [['google', 'before'], ['kakao', 'after'], ['kakao', 'absent']]) {
    const authCallbackUrl = 'moyeogo://auth/callback';
    const callbackUrl = `${authCallbackUrl}?code=current-code`;
    const socialAuthAttempt = { current: null };
    const browser = Promise.withResolvers();
    const opened = Promise.withResolvers();
    const exchanging = Promise.withResolvers();
    const reply = Promise.withResolvers();
    const applied = [];
    const diagnostics = [];
    const authDiagnostics = new AuthDiagnostics((diagnostic) => diagnostics.push(diagnostic));
    const user = { id: 'social-user', email: 'user@example.com', email_confirmed_at: '2026-12-10T00:00:00Z' };
    const staleSession = { access_token: 'stale-token', user: { ...user, id: 'old-user' } };
    const applyAuthUser = (sessionUser) => applied.push(sessionUser);
    const pendingStorage = new Map();
    const pendingSocialAuth = createPendingSocialAuthStore(memoryStorage(pendingStorage));
    const onAuthStateChange = new Function('socialAuthAttempt', 'applyAuthUser',
      `let latestUser; const active = true; const initialized = true; return ${listener}`)(socialAuthAttempt, applyAuthUser);
    const handleAuthCallback = createAuthCallbackHandler(authCallbackUrl, (code, { attempt, flowId }) => {
      assert.equal(code, 'current-code');
      assert.equal(flowId, 'current-flow');
      exchanging.resolve();
      return attempt.wait(() => reply.promise);
    });
    const bindings = {
      supabase: { auth: { signInWithOAuth: async (request) => {
        assert.equal(request.provider, provider);
        assert.equal(request.options.redirectTo, authCallbackUrl);
        assert.deepEqual(request.options.queryParams, provider === 'google' ? { prompt: 'select_account' } : undefined);
        assert.equal(pendingStorage.size, 0);
        return { data: { url: 'https://example.test/authorize', flowId: 'current-flow' } };
      } } },
      authBusy: false, socialAuthAttempt, authLinkAttempt: { current: null }, AuthAttempt, authDiagnostics,
      lastAuthLinkSource: { current: 'email' }, authCallbackUrl, pendingSocialAuth,
      waitForSocialAuthReturn, handleAuthCallback, parseAuthCallback, hasVerifiedEmailForApp, applyAuthUser,
      AUTH_BROWSER_TIMEOUT_MS, authFailureStatus, SOCIAL_AUTH_MESSAGES: {},
      WebBrowser: { openAuthSessionAsync: (_url, redirect) => {
        assert.equal(redirect, authCallbackUrl);
        opened.resolve();
        return browser.promise;
      } },
      Platform: { OS: 'android' },
      setAuthBusy() {}, setAuthMessage() {}, setCancelSocialReturn() {},
    };
    const signIn = new Function(...Object.keys(bindings), createSignIn)(...Object.values(bindings));
    const completed = signIn(provider);
    await opened.promise;
    const saved = JSON.parse(pendingStorage.get(PENDING_SOCIAL_AUTH_KEY));
    assert.deepEqual([saved.provider, saved.flowId], [provider, 'current-flow']);
    t.after(() => socialAuthAttempt.current?.attempt.cancel());
    await opened.promise;
    assert.equal(diagnostics.at(-1).stage, 'browser');
    socialAuthAttempt.current.receiveUrl(callbackUrl);
    browser.resolve({ type: 'success', url: callbackUrl });
    await exchanging.promise;
    assert.equal(diagnostics.at(-1).stage, 'exchange');
    assert.equal(diagnostics.at(-1).callbackSource, 'linking');
    assert.equal(diagnostics.at(-1).status, 'pending');
    if (eventOrder === 'before') {
      onAuthStateChange('SIGNED_IN', staleSession);
      assert.deepEqual(applied, []);
    }
    const session = { access_token: 'current-token', user };
    reply.resolve(session);
    await new Promise(setImmediate);
    assert.deepEqual(applied, [user]);
    await completed;
    assert.equal(pendingStorage.size, 0);
    assert.deepEqual(diagnostics.filter(({ status }) => status === 'success').map(({ stage }) => stage), ['url', 'browser', 'exchange']);
    assert.equal(diagnostics.filter(({ stage, status }) => stage === 'exchange' && status === 'pending').length, 1);
    assert.doesNotMatch(JSON.stringify(diagnostics), /current-code|current-token|stale-token|current-flow|user@example\.com|moyeogo:\/\//);
    if (eventOrder === 'after') {
      onAuthStateChange('TOKEN_REFRESHED', session);
      assert.deepEqual(applied, [user, user]);
    }
  }
});

test('프로필 조회가 시간 초과되면 진단을 유지하고 재시도에 성공하면 지웁니다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const effect = app.match(/^  useEffect\((\(\) => \{\r?\n    if \(authStatus !== 'signed-in' \|\| !authUser \|\| !supabase\) \{\r?\n      setSocialState\('loading'\);[\s\S]*?^  \}), \[/m)?.[1];
  assert.ok(effect);
  let diagnostic;
  let state;
  let errorMessage;
  const authDiagnostics = new AuthDiagnostics((current) => { diagnostic = current; });
  const reportBrowser = authDiagnostics.start('browser');
  reportBrowser({ type: 'browser-result', result: 'dismiss' });
  reportBrowser({ type: 'callback-received', source: 'linking' });
  const reportExchange = authDiagnostics.start('exchange');
  reportExchange({ type: 'settled', status: 'success' });

  const original = Promise.withResolvers();
  const retry = Promise.withResolvers();
  const replies = [original, retry];
  const bindings = {
    authDiagnostics, authStatus: 'signed-in', authUser: { id: 'social-user' }, supabase: {},
    activeNotificationUser: { current: 'social-user' }, AuthAttempt, AuthTimeoutError, authFailureStatus,
    loadSocialData: () => replies.shift().promise,
    setSocialState: (next) => { state = next; },
    setSocialError: (next) => { errorMessage = next; },
    setSocialProfile() {}, setSocialData() {}, setNicknameDraft() {}, setNotificationsEnabled() {},
  };
  const loadProfile = new Function(...Object.keys(bindings), `return ${effect}`)(...Object.values(bindings));
  const stopOriginal = loadProfile();
  assert.equal(diagnostic.stage, 'profile');
  assert.equal(diagnostic.status, 'pending');
  assert.equal(diagnostic.callbackSource, 'linking');
  await Promise.resolve();
  t.mock.timers.tick(AUTH_REQUEST_TIMEOUT_MS);
  await new Promise(setImmediate);
  assert.equal(state, 'error');
  assert.match(errorMessage, /시간이 초과/);
  assert.equal(diagnostic.status, 'timeout');
  assert.equal(diagnostic.elapsedMs, AUTH_REQUEST_TIMEOUT_MS);

  stopOriginal();
  const stopRetry = loadProfile();
  assert.equal(diagnostic.status, 'pending');
  assert.equal(diagnostic.browserResult, 'dismiss');
  original.reject(new Error('private-profile-error'));
  await new Promise(setImmediate);
  assert.equal(state, 'loading');
  assert.equal(errorMessage, '');
  retry.resolve({ profile: { user_id: 'social-user', nickname: 'test nickname', notifications_enabled: false } });
  await new Promise(setImmediate);
  assert.equal(state, 'ready');
  assert.equal(diagnostic, null);
  stopRetry();
});

test('중단된 PKCE 응답 본문이 늦게 도착해도 SDK에서 재시도의 세션이 유지됩니다', async () => {
  const source = readFileSync(new URL('../src/data/supabase.ts', import.meta.url), 'utf8');
  const moduleBody = stripTypeScriptTypes(source.replace(/^import .+$/gm, '').replace(/^export /gm, ''));
  const reading = Promise.withResolvers();
  const body = Promise.withResolvers();
  const controller = new AbortController();
  const retryController = new AbortController();
  const currentSession = { access_token: 'current-token', refresh_token: 'current-refresh', expires_in: 3600, user: { id: 'current-user' } };
  const network = async (_url, { signal, body: requestBody }) => {
    if (JSON.parse(requestBody).auth_code === 'new-code') {
      assert.equal(signal, retryController.signal);
      return Response.json(currentSession);
    }
    assert.equal(signal, controller.signal);
    const response = new Response();
    response.json = () => {
      reading.resolve();
      return body.promise;
    };
    return response;
  };
  const storage = new Map();
  const nativeStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  const env = { EXPO_PUBLIC_SUPABASE_URL: 'https://example.test', EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-key' };
  const loadClient = new Function('createClient', 'fetch', 'process', 'globalThis',
    `${moduleBody}\nreturn { supabase, exchangeAuthCode };`);
  const { supabase, exchangeAuthCode } = loadClient(createClient, network, { env }, { localStorage: nativeStorage });
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { skipBrowserRedirect: true } });
  assert.equal(error, null);
  const exchange = exchangeAuthCode('old-code', controller.signal, Date.now() + 30_000, data.flowId);
  await reading.promise;
  controller.abort();

  const retry = await supabase.auth.signInWithOAuth({ provider: 'kakao', options: { skipBrowserRedirect: true } });
  assert.equal(retry.error, null);
  const newResult = await exchangeAuthCode('new-code', retryController.signal, Date.now() + 30_000, retry.data.flowId);
  assert.equal(newResult.error, null);
  assert.equal(newResult.data.session.user.id, 'current-user');

  body.resolve({ access_token: 'late-token', refresh_token: 'late-refresh', expires_in: 3600, user: { id: 'old-user' } });
  const result = await exchange;
  assert.ok(result.error);
  assert.equal(result.data.session, null);
  assert.equal((await supabase.auth.getSession()).data.session.user.id, 'current-user');
});

test('Supabase OAuth 오류는 식별자 없이 처리하고 코드를 교환하지 않습니다', () => {
  const redirect = 'moyeogo://auth/callback';
  const errorParams = 'error=access_denied&error_code=oauth_error';
  const currentUrl = `${redirect}?${errorParams}#${errorParams}&sb=`;
  assert.deepEqual(parseAuthCallback(redirect, currentUrl), { code: null, error: 'access_denied' });
  assert.deepEqual(parseAuthCallback(redirect, `${redirect}#${errorParams}`), { code: null, error: 'access_denied' });

  const handleCallback = createAuthCallbackHandler(redirect, () => assert.fail('OAuth 오류에서 코드를 교환했습니다'));
  assert.equal(handleCallback(currentUrl), null);
  assert.equal(handleCallback(`${redirect}?code=unexpected&${errorParams}`), null);
});

test('식별자 없는 브라우저와 Linking 복귀 주소는 현재 PKCE 흐름에서 동일한 코드를 한 번만 교환합니다', async () => {
  const redirect = 'moyeogo://auth/callback';
  const currentUrl = `${redirect}?code=new-code`;
  const codes = [];
  const reply = Promise.withResolvers();
  const handleCallback = createAuthCallbackHandler(redirect, (code, flowId) => {
    codes.push([code, flowId]);
    return reply.promise;
  });

  const linking = handleCallback(currentUrl, 'retry-flow');
  const browser = handleCallback(currentUrl, 'retry-flow');
  assert.equal(browser, linking);
  assert.deepEqual(codes, [['new-code', 'retry-flow']]);
  reply.resolve('완료');
  assert.equal(await linking, '완료');
});

test('이전 버전의 시도 식별자가 달린 복귀 주소는 인증 링크로 처리하지 않습니다', () => {
  const redirect = 'moyeogo://auth/callback';
  const handleCallback = createAuthCallbackHandler(redirect, () => assert.fail('유효하지 않은 시도의 코드를 교환했습니다'));
  for (const url of [
    `${redirect}?code=old&moyeogo_attempt=cancelled`,
    `${redirect}?code=old#moyeogo_attempt=cancelled`,
    `${redirect}?code=old&moyeogo_attempt=`,
    `${redirect}?code=old&moyeogo_attempt=retry&moyeogo_attempt=cancelled`,
  ]) {
    assert.equal(parseAuthCallback(redirect, url), null);
    assert.equal(handleCallback(url), null);
  }
});

test('복귀 진단은 URL의 위치나 인증값 및 예상하지 않은 브라우저 결과 문자열을 전달하지 않습니다', async () => {
  const redirectUrl = 'exp://private-host/private-path';
  const url = `${redirectUrl}?co%64e=query-secret&access_token=query-token&email=user%40example.com` +
    '#refresh_token=fragment-token&provider_token=provider-secret&error_description=private-error';
  const events = [];
  const onReturnEvent = (event) => events.push(event);
  const returned = socialBrowserFixture({ redirectUrl, onReturnEvent });
  returned.browser.resolve({ type: 'success', url });
  assert.deepEqual(await returned.result, { type: 'success', url });

  const unexpected = socialBrowserFixture({ onReturnEvent });
  unexpected.browser.resolve({ type: 'private-error', url });
  await unexpected.result;
  assert.deepEqual(events, [
    { type: 'browser-result', result: 'success' },
    { type: 'callback-received', source: 'browser' },
    { type: 'browser-result', result: 'other' },
  ]);
});

test('인증 코드 교환은 중복 진단 없이 시간 초과와 일반 실패를 구분합니다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const redirect = 'moyeogo://auth/callback';
  const url = `${redirect}?code=private-code`;
  const reply = Promise.withResolvers();
  const attempt = new AuthAttempt();
  const statuses = [];
  const report = (status) => statuses.push(status);
  const handleCallback = createAuthCallbackHandler(redirect, () => attempt.wait(() => reply.promise));
  const exchange = handleCallback(url, undefined, report);
  assert.equal(handleCallback(url, undefined, report), exchange);
  const timedOut = assert.rejects(exchange, AuthTimeoutError);
  await Promise.resolve();
  t.mock.timers.tick(AUTH_REQUEST_TIMEOUT_MS);
  await timedOut;
  reply.resolve({ access_token: 'private-token' });
  await new Promise(setImmediate);
  assert.deepEqual(statuses, ['pending', 'timeout']);

  const fails = createAuthCallbackHandler(redirect, async () => { throw new Error('private-server-error'); });
  await assert.rejects(fails(url, undefined, report), /private-server-error/);
  assert.deepEqual(statuses, ['pending', 'timeout', 'pending', 'failed']);
});

function signOutFixture(unregisterPushToken) {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const handler = app.match(/^  const signOut = (async \(\) => \{[\s\S]*?^  \});$/m)?.[1];
  assert.ok(handler, 'App.tsx에 로그아웃 핸들러가 있어야 합니다');
  const calls = [];
  const state = { busy: false, signingOut: { current: false }, newGroupFlow: { current: null } };
  const supabase = {
    auth: { signOut: async () => { calls.push(['auth.signOut']); return { error: null }; } },
  };
  const bindings = {
    supabase,
    authUser: { id: 'alice' },
    signingOut: state.signingOut,
    newGroupFlow: state.newGroupFlow,
    setAuthBusy: (busy) => { state.busy = busy; },
    setAuthMessage: (message) => calls.push(['authMessage', message]),
    unregisterPushToken: async (client, userId) => {
      assert.equal(client, supabase);
      calls.push(['unregisterPushToken', userId]);
      await unregisterPushToken();
    },
    Alert: { alert: (...args) => calls.push(['alert', ...args]) },
  };
  const signOut = new Function(...Object.keys(bindings), `return ${handler}`)(...Object.values(bindings));
  return { signOut, state, calls };
}

test('알림 연결 해제 실패는 현재 화면에 표시되고 같은 로그아웃 버튼으로 재시도할 수 있습니다', async () => {
  const reply = Promise.withResolvers();
  let offline = true;
  const { signOut, state, calls } = signOutFixture(() => offline ? reply.promise : undefined);

  const attempt = signOut();
  assert.equal(state.busy, true);
  assert.equal(state.signingOut.current, true);
  await signOut();
  assert.deepEqual(calls, [['unregisterPushToken', 'alice']]);
  reply.reject(new Error('private server response'));
  await attempt;

  assert.deepEqual(calls, [
    ['unregisterPushToken', 'alice'],
    ['alert', '로그아웃하지 못했어요', '기기 알림 연결을 해제하지 못해 로그인 상태가 유지됐어요. 인터넷 연결을 확인한 뒤 이 화면에서 로그아웃 버튼을 다시 눌러 주세요.'],
  ]);
  assert.equal(state.busy, false);
  assert.equal(state.signingOut.current, false);

  offline = false;
  await signOut();
  assert.deepEqual(calls.slice(2), [
    ['unregisterPushToken', 'alice'],
    ['auth.signOut'],
    ['authMessage', '로그아웃되었습니다.'],
  ]);
  assert.equal(state.busy, false);
  assert.equal(state.signingOut.current, false);
});

test('로그아웃하면 홈·여행 탭에서 이어진 새 모임 흐름이 지워집니다', async () => {
  const { signOut, state, calls } = signOutFixture(() => undefined);
  state.newGroupFlow.current = { from: 'home', stage: 'group', groupId: 'g1' };
  await signOut();
  assert.equal(state.newGroupFlow.current, null);
  assert.deepEqual(calls, [['unregisterPushToken', 'alice'], ['auth.signOut'], ['authMessage', '로그아웃되었습니다.']]);

  const failed = signOutFixture(() => Promise.reject(new Error('offline')));
  failed.state.newGroupFlow.current = { from: 'trips', stage: 'create-trip', groupId: 'g2' };
  await failed.signOut();
  assert.equal(failed.state.newGroupFlow.current, null);
});

function memoryStorage(map) {
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
    removeItem: (key) => { map.delete(key); },
  };
}

test('앱이 다시 시작되어도 남은 소셜 로그인 시도는 한 번만, 제한 시간 안에서만 이어받습니다', () => {
  let now = 1_000_000;
  const map = new Map();
  const store = createPendingSocialAuthStore(memoryStorage(map), () => now);

  store.save('kakao', 'flow-1');
  assert.doesNotMatch(map.get(PENDING_SOCIAL_AUTH_KEY), /verifier/);
  assert.deepEqual(store.take(), { provider: 'kakao', flowId: 'flow-1', startedAt: 1_000_000 });
  assert.equal(store.take(), null);

  store.save('google', 'flow-2');
  now += PENDING_SOCIAL_AUTH_MAX_AGE_MS + 1;
  assert.equal(store.take(), null);
  assert.equal(map.size, 0);

  store.save('google', 'flow-3');
  store.clear('other-flow');
  assert.equal(map.size, 1);
  store.clear('flow-3');
  assert.equal(map.size, 0);

  map.set(PENDING_SOCIAL_AUTH_KEY, '{broken');
  assert.equal(store.take(), null);
  map.set(PENDING_SOCIAL_AUTH_KEY, JSON.stringify({ provider: 'naver', flowId: 'x', startedAt: now }));
  assert.equal(store.take(), null);
  assert.equal(createPendingSocialAuthStore(undefined).take(), null);
});

test('재시작 후 도착한 소셜 콜백은 결과별로 성공·다시 시도 안내를 구분합니다', async () => {
  const redirect = 'moyeogo://auth/callback';
  const verifierMissing = Object.assign(new Error('missing'), { name: 'AuthPKCECodeVerifierMissingError', code: 'pkce_code_verifier_not_found' });
  const exchanged = [];
  const exchange = (result) => (url) => { exchanged.push(url); return typeof result === 'function' ? result() : Promise.resolve(result); };

  assert.equal(await completeRestoredSocialAuth(redirect, `${redirect}?code=c1`, exchange({ user: {} })), 'success');
  assert.equal(await completeRestoredSocialAuth(redirect, `${redirect}?code=c2`, exchange(null)), 'failed');
  assert.equal(await completeRestoredSocialAuth(redirect, `${redirect}?code=c3`, exchange(() => Promise.reject(verifierMissing))), 'verifier-missing');
  assert.equal(await completeRestoredSocialAuth(redirect, `${redirect}?code=c4`, exchange(() => Promise.reject(new AuthTimeoutError()))), 'timeout');
  assert.equal(await completeRestoredSocialAuth(redirect, `${redirect}?error=access_denied`, exchange(null)), 'provider-error');
  assert.equal(exchanged.length, 4);

  assert.equal(restoredSocialAuthMessage('google', 'success'), '');
  assert.match(restoredSocialAuthMessage('kakao', 'verifier-missing'), /^카카오 .*다시 시도해 주세요\.$/);
  assert.match(restoredSocialAuthMessage('google', 'provider-error'), /^Google/);
});

test('앱이 꺼진 뒤 소셜 콜백으로 시작되면 저장된 흐름으로 한 번만 교환하고 로그인을 마칩니다', async () => {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const source = app.match(/^    const handleIncomingUrl = (async [\s\S]*?^    \});$/m)?.[1];
  assert.ok(source);
  const authCallbackUrl = 'moyeogo://auth/callback';
  const run = async ({ pending, url, exchangeResult }) => {
    const map = new Map();
    const pendingSocialAuth = createPendingSocialAuthStore(memoryStorage(map));
    if (pending) pendingSocialAuth.save(pending, 'saved-flow');
    const exchanges = [];
    const messages = [];
    const busy = [];
    const handleAuthCallback = createAuthCallbackHandler(authCallbackUrl, (code, { flowId }) => {
      exchanges.push([code, flowId]);
      return typeof exchangeResult === 'function' ? exchangeResult() : Promise.resolve(exchangeResult);
    });
    const bindings = {
      active: true, receivedLiveInvitation: false, parseGroupInvitationLink: () => null,
      setInvitationLink() {}, linkSession: {}, parseAuthCallback, authCallbackUrl,
      socialAuthAttempt: { current: null }, authLinkAttempt: { current: null }, handleAuthCallback,
      pendingSocialAuth, AuthAttempt, AuthTimeoutError, completeRestoredSocialAuth, restoredSocialAuthMessage,
      lastAuthLinkSource: { current: 'email' },
      setAuthBusy: (value) => busy.push(value), setAuthMessage: (value) => messages.push(value),
    };
    const handle = new Function(...Object.keys(bindings), `return ${stripTypeScriptTypes(`(${source})`)};`)(...Object.values(bindings));
    await handle(url, false);
    await handle(url, true);
    return { exchanges, messages, busy, map };
  };

  const ok = await run({ pending: 'kakao', url: `${authCallbackUrl}?code=cold-code`, exchangeResult: { user: { id: 'u' } } });
  assert.deepEqual(ok.exchanges, [['cold-code', 'saved-flow']]);
  assert.equal(ok.messages.at(-1), '');
  assert.deepEqual(ok.busy, [true, false]);
  assert.equal(ok.map.size, 0);

  const verifierMissing = Object.assign(new Error('missing'), { code: 'pkce_code_verifier_not_found' });
  const lost = await run({ pending: 'google', url: `${authCallbackUrl}?code=lost-code`, exchangeResult: () => Promise.reject(verifierMissing) });
  assert.match(lost.messages.at(-1), /^Google .*다시 시도해 주세요\.$/);
  assert.deepEqual(lost.busy, [true, false]);

  const withoutPending = await run({ pending: null, url: `${authCallbackUrl}?code=plain-code`, exchangeResult: { user: {} } });
  assert.deepEqual(withoutPending.exchanges, [['plain-code', undefined]]);
  assert.deepEqual(withoutPending.busy, []);
});
