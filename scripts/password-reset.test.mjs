import test from 'node:test';
import assert from 'node:assert/strict';
import { AuthTimeoutError } from '../src/domain/authFlow.ts';
import * as passwordPolicy from '../src/domain/passwordPolicy.ts';
import {
  PASSWORD_RESET_MESSAGES,
  PENDING_RECOVERY_KEY,
  PENDING_RECOVERY_MAX_AGE_MS,
  PasswordRecoveryExpiredError,
  createPendingRecoveryStore,
  formatResetCountdown,
  getSignupPasswordError,
  getSignupPasswordRequirements,
  maskEmail,
  passwordResetErrorMessage,
  requestOutcome,
  sanitizeOtpInput,
} from '../src/domain/passwordReset.ts';

const apiError = (status, code, message = 'server text') => Object.assign(new Error(message), { name: 'AuthApiError', status, code });

function memoryStorage(map = new Map()) {
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

test('request outcome hides whether an account exists', () => {
  assert.equal(requestOutcome(null), 'sent');
  // 가입 안 된 주소·소셜 전용 계정 등 4xx 응답은 모두 성공과 같다.
  assert.equal(requestOutcome(apiError(400, 'user_not_found')), 'sent');
  assert.equal(requestOutcome(apiError(422, 'email_address_invalid')), 'sent');
  assert.equal(requestOutcome(apiError(403, 'email_provider_disabled')), 'sent');
  assert.equal(requestOutcome(apiError(429, 'over_email_send_rate_limit')), 'rate-limited');
  assert.equal(requestOutcome(apiError(400, 'over_request_rate_limit')), 'rate-limited');
});

test('request outcome reports server and network failures', () => {
  assert.equal(requestOutcome(apiError(500, 'unexpected_failure')), 'failed');
  assert.equal(requestOutcome(apiError(502, '')), 'failed');
  assert.equal(requestOutcome(apiError(503, 'something_new')), 'failed');
  assert.equal(requestOutcome(apiError(400, 'unexpected_failure')), 'failed');
  assert.equal(requestOutcome(apiError(400, 'email_send_failed')), 'failed');
  assert.equal(requestOutcome(new AuthTimeoutError()), 'failed');
  assert.equal(requestOutcome(Object.assign(new Error('fetch failed'), { name: 'AuthRetryableFetchError', status: 0 })), 'failed');
  assert.equal(requestOutcome(new TypeError('Network request failed')), 'failed');
  assert.equal(PASSWORD_RESET_MESSAGES.sendFailed, '메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.');
});

test('error messages are plain and never echo server text', () => {
  const cases = [
    [apiError(429, 'over_email_send_rate_limit'), PASSWORD_RESET_MESSAGES.rateLimited, false],
    [apiError(403, 'otp_expired', 'Token has expired or is invalid'), PASSWORD_RESET_MESSAGES.invalidCode, false],
    [apiError(403, undefined), PASSWORD_RESET_MESSAGES.invalidCode, false],
    [apiError(422, 'same_password'), PASSWORD_RESET_MESSAGES.samePassword, false],
    [apiError(422, 'weak_password'), PASSWORD_RESET_MESSAGES.weakPassword, false],
    [Object.assign(new Error('Auth session missing!'), { name: 'AuthSessionMissingError', status: 400 }), PASSWORD_RESET_MESSAGES.restart, true],
    [apiError(403, 'session_not_found'), PASSWORD_RESET_MESSAGES.restart, true],
    [new PasswordRecoveryExpiredError(), PASSWORD_RESET_MESSAGES.restart, true],
    [new AuthTimeoutError(), PASSWORD_RESET_MESSAGES.timeout, false],
    [apiError(500, 'unexpected_failure', 'User a@b.com not found'), PASSWORD_RESET_MESSAGES.failed, false],
    [undefined, PASSWORD_RESET_MESSAGES.failed, false],
  ];
  for (const [error, message, restart] of cases) {
    const result = passwordResetErrorMessage(error);
    assert.deepEqual(result, { message, restart });
    assert.ok(!result.message.includes('server text') && !result.message.includes('a@b.com'));
  }
  // 계정 존재를 드러내는 코드도 일반 문구로만 나온다.
  assert.equal(passwordResetErrorMessage(apiError(400, 'user_not_found')).message, PASSWORD_RESET_MESSAGES.failed);
});

test('pending recovery store expires after ten minutes and keeps no secrets', () => {
  let now = 1_000_000;
  const map = new Map();
  const store = createPendingRecoveryStore(memoryStorage(map), () => now);
  assert.equal(store.status(), 'none');
  store.save();
  assert.deepEqual(Object.keys(JSON.parse(map.get(PENDING_RECOVERY_KEY))), ['startedAt']);
  assert.equal(store.status(), 'active');
  now += PENDING_RECOVERY_MAX_AGE_MS;
  assert.equal(store.status(), 'active');
  now += 1;
  assert.equal(store.status(), 'expired');
  store.clear();
  assert.equal(store.status(), 'none');
  assert.equal(map.has(PENDING_RECOVERY_KEY), false);
});

test('a damaged or future pending recovery never counts as none', () => {
  const map = new Map();
  const store = createPendingRecoveryStore(memoryStorage(map), () => 5_000);
  for (const raw of ['{', 'null', '"text"', '{"startedAt":"1"}', '{}', '{"startedAt":9000}']) {
    map.set(PENDING_RECOVERY_KEY, raw);
    assert.equal(store.status(), 'expired', raw);
  }
});

test('pending recovery store tolerates missing or failing storage', () => {
  const missing = createPendingRecoveryStore(undefined);
  missing.save();
  missing.clear();
  assert.equal(missing.status(), 'none');
  const broken = createPendingRecoveryStore({
    getItem: () => { throw new Error('locked'); },
    setItem: () => { throw new Error('locked'); },
    removeItem: () => { throw new Error('locked'); },
  });
  broken.save();
  broken.clear();
  assert.equal(broken.status(), 'none');
});

test('otp input keeps up to six digits only', () => {
  assert.equal(sanitizeOtpInput('12 3-45a6789'), '123456');
  assert.equal(sanitizeOtpInput('abc'), '');
  assert.equal(sanitizeOtpInput('０12'), '12');
});

test('maskEmail hides the address for diagnostics', () => {
  assert.equal(maskEmail('abc@daum.net'), 'a***@d***.net');
  assert.equal(maskEmail(' user.name@gmail.com '), 'u***@g***.com');
  assert.equal(maskEmail('a@localhost'), 'a***@l***');
  assert.equal(maskEmail('not-an-email'), '***');
  assert.equal(maskEmail('@x.com'), '***');
  assert.ok(!maskEmail('secretname@naver.com').includes('secretname'));
});

test('countdown uses m:ss', () => {
  assert.equal(formatResetCountdown(180), '3:00');
  assert.equal(formatResetCountdown(161), '2:41');
  assert.equal(formatResetCountdown(42), '0:42');
  assert.equal(formatResetCountdown(-3), '0:00');
});

test('new password reuses the signup password policy', () => {
  assert.equal(getSignupPasswordRequirements, passwordPolicy.getSignupPasswordRequirements);
  assert.equal(getSignupPasswordError, passwordPolicy.getSignupPasswordError);
  assert.equal(getSignupPasswordError('Abcdefg!', 'Abcdefg!'), null);
  assert.equal(getSignupPasswordError('Abcdefg!', 'Abcdefg?'), '비밀번호 확인이 일치하지 않아요.');
});
