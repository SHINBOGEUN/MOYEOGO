import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getSignupPasswordError, getSignupPasswordRequirements } from '../src/domain/passwordPolicy.ts';
import { hasVerifiedEmailForApp, isDuplicateSignupResponse } from '../src/domain/authSignup.ts';
import { createAuthCallbackHandler } from '../src/domain/authCallback.ts';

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
