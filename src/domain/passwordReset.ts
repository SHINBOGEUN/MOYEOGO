import { AuthTimeoutError } from './authFlow.ts';

export { getSignupPasswordError, getSignupPasswordRequirements } from './passwordPolicy.ts';

/** 비밀번호 찾기 단계: 이메일 입력 → 메일 속 6자리 번호 → 새 비밀번호 */
export type PasswordResetStep = 'request' | 'code' | 'new-password';

export const PASSWORD_RESET_MESSAGES = {
  invalidEmail: '이메일 주소 형식을 확인해 주세요.',
  rateLimited: '잠시 후 다시 시도해 주세요.',
  invalidCode: '번호가 맞지 않거나 시간이 지났어요. 다시 받아 주세요.',
  samePassword: '지금 쓰는 비밀번호와 다른 비밀번호로 정해 주세요.',
  weakPassword: '더 어려운 비밀번호로 정해 주세요.',
  restart: '시간이 지나 처음부터 다시 해야 해요.',
  timeout: '요청 시간이 초과됐어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.',
  failed: '요청을 처리하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.',
  resent: '새 인증번호를 보냈어요. 이전 번호 대신 새 번호를 입력해 주세요.',
  sendFailed: '메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.',
} as const;

/** 앱 안에서 복구 시간(10분)이 지난 것을 알리는 표식 오류 */
export class PasswordRecoveryExpiredError extends Error {
  constructor() {
    super('Password recovery expired');
    this.name = 'PasswordRecoveryExpiredError';
  }
}

const SESSION_ERROR_CODES = new Set([
  'session_not_found', 'session_expired', 'refresh_token_not_found', 'refresh_token_already_used', 'bad_jwt', 'no_authorization',
]);

function errorFields(error: unknown) {
  if (!error || typeof error !== 'object') return { code: '', status: undefined as number | undefined, name: '' };
  const { code, status, name } = error as { code?: unknown; status?: unknown; name?: unknown };
  return {
    code: typeof code === 'string' ? code : '',
    status: typeof status === 'number' ? status : undefined,
    name: typeof name === 'string' ? name : '',
  };
}

const isRateLimited = (code: string, status: number | undefined) =>
  status === 429 || code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit';

/**
 * Supabase 오류를 쉬운 문구로 바꾼다. 서버 원문은 보여주지 않는다.
 * restart=true면 복구 세션이 없거나 만료되어 1단계부터 다시 해야 한다.
 */
export function passwordResetErrorMessage(error: unknown): { message: string; restart: boolean } {
  const { code, status, name } = errorFields(error);
  if (error instanceof PasswordRecoveryExpiredError || name === 'AuthSessionMissingError' || SESSION_ERROR_CODES.has(code)) {
    return { message: PASSWORD_RESET_MESSAGES.restart, restart: true };
  }
  if (isRateLimited(code, status)) return { message: PASSWORD_RESET_MESSAGES.rateLimited, restart: false };
  if (code === 'same_password') return { message: PASSWORD_RESET_MESSAGES.samePassword, restart: false };
  if (code === 'weak_password') return { message: PASSWORD_RESET_MESSAGES.weakPassword, restart: false };
  if (code === 'otp_expired' || code.startsWith('invalid') || status === 403) {
    return { message: PASSWORD_RESET_MESSAGES.invalidCode, restart: false };
  }
  if (error instanceof AuthTimeoutError) return { message: PASSWORD_RESET_MESSAGES.timeout, restart: false };
  return { message: PASSWORD_RESET_MESSAGES.failed, restart: false };
}

/** 계정 존재와 상관없이 서버·메일 발송 쪽 고장을 뜻하는 코드 */
const SEND_FAILURE_CODES = new Set(['unexpected_failure', 'email_send_failed', 'smtp_error', 'hook_timeout', 'hook_timeout_after_retry']);

/**
 * 인증번호 요청 결과. 가입 안 된 주소·소셜 전용 계정 같은 4xx 응답은
 * 계정 존재를 드러내지 않도록 성공과 같은 'sent'로 처리한다(가입 안 된 주소도 서버는 200을 준다).
 * 응답을 못 받았거나(네트워크·시간 초과) 서버 고장(5xx)·메일 발송 실패는 'failed'.
 */
export function requestOutcome(error: unknown): 'sent' | 'rate-limited' | 'failed' {
  if (!error) return 'sent';
  const { code, status, name } = errorFields(error);
  if (isRateLimited(code, status)) return 'rate-limited';
  if (error instanceof AuthTimeoutError || name === 'AuthRetryableFetchError' || !status) return 'failed';
  if (status >= 500 || SEND_FAILURE_CODES.has(code)) return 'failed';
  return 'sent';
}

export const sanitizeOtpInput = (text: string) => text.replace(/\D/g, '').slice(0, 6);

/** 진단 로그용: abc@daum.net → a***@d***.net */
export function maskEmail(email: string) {
  const trimmed = email.trim();
  const at = trimmed.lastIndexOf('@');
  if (at <= 0 || at === trimmed.length - 1) return '***';
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const tld = dot > 0 && dot < domain.length - 1 ? domain.slice(dot) : '';
  return `${Array.from(local)[0]}***@${Array.from(domain)[0]}***${tld}`;
}

/** 남은 초를 m:ss로 (2:41) */
export const formatResetCountdown = (seconds: number) => {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
};

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const PENDING_RECOVERY_KEY = 'moyeogo-pending-recovery';
export const PENDING_RECOVERY_MAX_AGE_MS = 10 * 60_000;

export type PendingRecoveryStatus = 'none' | 'active' | 'expired';

/**
 * 인증번호 확인으로 받은 복구 세션이 새 비밀번호를 정하기 전에 앱(홈)으로 들어가지 않도록 표시해 둔다.
 * 시작 시각만 저장한다(이메일·번호·비밀번호 없음). 앱을 다시 켜도 10분 안이면 새 비밀번호 화면으로 간다.
 */
export function createPendingRecoveryStore(storage: KeyValueStorage | null | undefined, now: () => number = Date.now) {
  return {
    save() {
      try {
        storage?.setItem(PENDING_RECOVERY_KEY, JSON.stringify({ startedAt: now() }));
      } catch { /* 저장소가 없으면 이 실행 안에서만 막는다. */ }
    },
    /** 값이 있는데 읽을 수 없으면 홈으로 새지 않도록 만료로 본다. */
    status(): PendingRecoveryStatus {
      let raw: string | null | undefined;
      try {
        raw = storage?.getItem(PENDING_RECOVERY_KEY);
      } catch {
        return 'none';
      }
      if (raw === null || raw === undefined) return 'none';
      try {
        const value: unknown = JSON.parse(raw);
        const startedAt = value && typeof value === 'object' ? (value as Record<string, unknown>).startedAt : undefined;
        if (typeof startedAt !== 'number' || !Number.isFinite(startedAt)) return 'expired';
        const age = now() - startedAt;
        return age >= 0 && age <= PENDING_RECOVERY_MAX_AGE_MS ? 'active' : 'expired';
      } catch {
        return 'expired';
      }
    },
    clear() {
      try { storage?.removeItem(PENDING_RECOVERY_KEY); } catch { /* 지울 값이 없다. */ }
    },
  };
}
