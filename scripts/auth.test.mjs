import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { getSignupPasswordError, getSignupPasswordRequirements } from '../src/domain/passwordPolicy.ts';
import { hasVerifiedEmailForApp, isDuplicateSignupResponse } from '../src/domain/authSignup.ts';
import {
  createAuthCallbackHandler,
  createSocialAuthRedirectUrl,
  matchesSocialAuthAttempt,
  parseAuthCallback,
  waitForSocialAuthReturn,
} from '../src/domain/authCallback.ts';
import { AUTH_BROWSER_TIMEOUT_MS, AuthAttempt, AuthTimeoutError } from '../src/domain/authFlow.ts';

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

function socialBrowserFixture({ android = true, attemptId = 'current' } = {}) {
  const redirectUrl = 'moyeogo://auth/callback';
  const url = `${createSocialAuthRedirectUrl(redirectUrl, attemptId)}&code=${attemptId}-code`;
  const browser = Promise.withResolvers();
  const linked = Promise.withResolvers();
  const waiting = Promise.withResolvers();
  let dismissCount = 0;
  const attempt = new AuthAttempt();
  const result = attempt.wait((signal) => waitForSocialAuthReturn({
    openBrowser: () => browser.promise,
    dismissBrowser: () => { dismissCount += 1; },
    callbackUrl: linked.promise,
    redirectUrl,
    attemptId,
    signal,
    android,
    onWaitingForCallback: waiting.resolve,
  }), AUTH_BROWSER_TIMEOUT_MS);
  return { result, browser, linked, waiting, url, get dismissCount() { return dismissCount; } };
}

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

  const retry = socialBrowserFixture({ attemptId: 'retry' });
  first.linked.resolve(first.url);
  retry.browser.resolve({ type: 'success', url: first.url });
  await retry.waiting.promise;
  retry.linked.resolve(retry.url);
  assert.deepEqual(await retry.result, { type: 'success', url: retry.url });
});

test('Android 앱 복귀 후 콜백이 없으면 120초 제한에서 기다림을 종료합니다', async (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const fixture = socialBrowserFixture();
  const timedOut = assert.rejects(fixture.result, AuthTimeoutError);
  fixture.browser.resolve({ type: 'dismiss' });
  await fixture.waiting.promise;
  t.mock.timers.tick(AUTH_BROWSER_TIMEOUT_MS);
  await timedOut;
  fixture.linked.resolve(fixture.url);
  assert.equal(fixture.dismissCount, 1);
});

test('브라우저의 명시적인 취소와 iOS 닫기는 즉시 처리합니다', async () => {
  for (const [android, type] of [[true, 'cancel'], [false, 'cancel'], [false, 'dismiss']]) {
    const { result, browser } = socialBrowserFixture({ android });
    browser.resolve({ type });
    assert.deepEqual(await result, { type });
  }
});

test('설치된 Supabase SDK가 OAuth 요청에 시도 식별자를 쿼리로 전달합니다', async () => {
  const client = createClient('https://example.supabase.co', 'test-key', {
    auth: { flowType: 'pkce', autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
  const redirect = 'moyeogo://auth/callback';
  const redirectTo = createSocialAuthRedirectUrl(redirect, 'retry');
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });

  assert.equal(error, null);
  assert.ok(data.flowId);
  const authorizeUrl = new URL(data.url);
  assert.ok(authorizeUrl.searchParams.get('code_challenge'));
  assert.equal(authorizeUrl.searchParams.get('redirect_to'), `${redirect}?moyeogo_attempt=retry`);
});

test('Supabase OAuth 오류가 프래그먼트를 덮어써도 현재 시도를 식별합니다', () => {
  const redirect = 'moyeogo://auth/callback';
  const errorParams = 'error=access_denied&error_code=oauth_error';
  const legacyUrl = `${redirect}?${errorParams}#${errorParams}&sb=`;
  const currentUrl = `${redirect}?${errorParams}&moyeogo_attempt=retry#${errorParams}&sb=`;
  const current = parseAuthCallback(redirect, currentUrl);

  assert.equal(matchesSocialAuthAttempt(parseAuthCallback(redirect, legacyUrl), 'retry'), false);
  assert.deepEqual(current, { code: null, error: 'access_denied', attemptId: 'retry' });
  assert.equal(matchesSocialAuthAttempt(current, 'retry'), true);
  assert.equal(matchesSocialAuthAttempt(current, 'next'), false);
  const handleCallback = createAuthCallbackHandler(redirect, () => assert.fail('OAuth 오류에서 코드를 교환했습니다'));
  assert.equal(handleCallback(currentUrl, undefined, 'retry'), null);
  assert.equal(handleCallback(`${redirect}?code=unexpected&${errorParams}&moyeogo_attempt=retry`, undefined, 'retry'), null);
});

test('시도 식별자가 있는 브라우저와 Linking 복귀 주소는 동일한 코드를 한 번만 교환합니다', async () => {
  const redirect = 'moyeogo://auth/callback';
  const previousUrl = `${redirect}?code=old-code&moyeogo_attempt=first`;
  const currentUrl = `${redirect}?code=new-code&moyeogo_attempt=retry`;
  const unmarkedUrl = `${redirect}?code=unmarked`;
  const codes = [];
  const reply = Promise.withResolvers();
  const handleCallback = createAuthCallbackHandler(redirect, (code, attemptId) => {
    codes.push([code, attemptId]);
    return reply.promise;
  });
  const acceptCurrentCallback = (url) => handleCallback(url, 'retry', 'retry');

  assert.equal(matchesSocialAuthAttempt(parseAuthCallback(redirect, currentUrl), 'retry'), true);
  assert.equal(matchesSocialAuthAttempt(parseAuthCallback(redirect, previousUrl), 'retry'), false);
  assert.equal(matchesSocialAuthAttempt(parseAuthCallback(redirect, unmarkedUrl), 'retry'), false);
  assert.equal(acceptCurrentCallback(previousUrl), null);
  assert.equal(acceptCurrentCallback(unmarkedUrl), null);
  const linking = acceptCurrentCallback(currentUrl);
  const browser = acceptCurrentCallback(currentUrl);
  assert.equal(browser, linking);
  assert.deepEqual(codes, [['new-code', 'retry']]);
  reply.resolve('완료');
  assert.equal(await linking, '완료');
});

test('취소된 시도의 지연 복귀와 잘못된 식별자가 일반 인증 링크로 처리되지 않습니다', () => {
  const redirect = 'moyeogo://auth/callback';
  const handleCallback = createAuthCallbackHandler(redirect, () => assert.fail('유효하지 않은 시도의 코드를 교환했습니다'));
  for (const url of [
    `${redirect}?code=old&moyeogo_attempt=cancelled`,
    `${redirect}?code=old#moyeogo_attempt=cancelled`,
    `${redirect}?code=old&moyeogo_attempt=`,
    `${redirect}?code=old&moyeogo_attempt=retry&moyeogo_attempt=cancelled`,
  ]) {
    assert.equal(handleCallback(url, undefined), null);
    assert.equal(handleCallback(url, undefined, 'retry'), null);
  }
});

function signOutFixture(unregisterPushToken) {
  const app = readFileSync(new URL('../App.tsx', import.meta.url), 'utf8');
  const handler = app.match(/^  const signOut = (async \(\) => \{[\s\S]*?^  \});$/m)?.[1];
  assert.ok(handler, 'App.tsx에 로그아웃 핸들러가 있어야 합니다');
  const calls = [];
  const state = { busy: false, signingOut: { current: false } };
  const supabase = {
    auth: { signOut: async () => { calls.push(['auth.signOut']); return { error: null }; } },
  };
  const bindings = {
    supabase,
    authUser: { id: 'alice' },
    signingOut: state.signingOut,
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
