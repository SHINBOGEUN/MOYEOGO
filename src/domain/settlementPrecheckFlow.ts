// 정산 요청·완료 직전 확인 흐름 (작업지시 261222_49, qa 수정).
// 순서: 보내는 중 검사 → 서버 불러오기(시간 제한) → 누른 순간 화면(기준)과 비교 → 보내는 중 다시 검사 → 진행.
// App.tsx는 의존성(불러오기·반영·안내)만 넘긴다. 정산 계산식·서버 호출 종류는 바꾸지 않는다.
import { compareSettlementInputs } from './settlementPrecheck.ts';
import type { Expense, Member } from './settlement';

/** 서버 재조회를 기다리는 최대 시간(ms). 넘으면 안내하고 버튼을 푼다. */
export const SETTLEMENT_PRECHECK_TIMEOUT_MS = 15_000;

type ExpenseInput = Pick<Expense, 'id' | 'amount' | 'payerId' | 'participantIds'>;

/** 버튼을 누른 순간 화면에 보인 내용(완료는 확인창을 띄운 순간). */
export type SettlementPrecheckBaseline = {
  members: readonly Member[];
  expenses: readonly ExpenseInput[];
};

export type SettlementPrecheckFailureCause = 'connection' | 'permission' | 'other';

/** 멈춰야 하는 이 여행의 진행 중 작업 (261222_50).
 * saving: 수정·삭제·정산 처리 저장 중 / expense-busy: 새 지출 초안 저장·제출 중 / drafts: 못 보낸 지출 초안이 남음 */
export type SettlementPendingKind = 'saving' | 'expense-busy' | 'drafts';

export type SettlementPrecheckNotice =
  | { kind: 'pending'; pending?: SettlementPendingKind }
  | { kind: 'changed' }
  | { kind: 'timeout' }
  | { kind: 'load-failed'; cause: SettlementPrecheckFailureCause }
  /** 요청·완료 RPC 응답이 끊겼고 다시 불러와도 결과를 확인하지 못함 (261222_50) */
  | { kind: 'unconfirmed' };

export type SettlementPrecheckFlowOutcome<S> =
  | { status: 'proceed'; snapshot: S }
  | { status: 'stopped'; reason: 'pending' | 'changed' | 'timeout' | 'load-failed' | 'stale' | 'cancelled' };

/** 지출 초안 분류 (261222_50 (나)).
 * block: 저장·다시 제출할 수 있는 초안(아직 제출 안 함, 또는 safeToResend)이 있음 → 멈춤
 * warn: "서버 반영 미확인"(제출했고 다시 보낼 수 없음)만 있음 → 개수 알리고 계속할지 묻기
 * ok: 초안 없음 */
export type SettlementDraftCheck = { status: 'block' } | { status: 'warn'; count: number } | { status: 'ok' };

export function classifySettlementDrafts(
  drafts: readonly { submission?: { safeToResend: boolean } }[] | null | undefined,
): SettlementDraftCheck {
  const list = drafts ?? [];
  if (list.some(({ submission }) => !submission || submission.safeToResend)) return { status: 'block' };
  return list.length ? { status: 'warn', count: list.length } : { status: 'ok' };
}

/** "서버 반영 미확인" 초안 확인창 문구 */
export function unconfirmedDraftsConfirmMessage(count: number): { title: string; body: string } {
  return {
    title: `저장됐는지 확인되지 않은 지출이 ${count}건 있어요`,
    body: '목록에 없으면 정산에서 빠져요.',
  };
}

export type SettlementPrecheckFlowDeps<S extends { expenses: readonly ExpenseInput[] }> = {
  baseline: SettlementPrecheckBaseline;
  /** 이 여행에 서버로 보내는 중·저장 중인 변경, 못 보낸 지출 초안이 있는지. true는 'saving'으로 본다 */
  hasPendingOps: () => boolean | SettlementPendingKind | null | undefined;
  load: () => Promise<S>;
  /** 화면·계정이 그대로인지(바뀌었으면 조용히 멈춤) */
  isCurrent: () => boolean;
  /** 새 내용 반영. 금액은 바로, 사진 내려받기는 뒤에서(기다리지 않음) */
  apply: (snapshot: S) => void | Promise<void>;
  notify: (notice: SettlementPrecheckNotice) => void;
  timeoutMs?: number;
  /** "서버 반영 미확인" 초안 개수(진행 직전에 다시 셈). 0이면 묻지 않음 */
  unconfirmedDraftCount?: () => number;
  /** 미확인 초안이 있을 때 취소/계속 확인. true(계속)일 때만 진행 */
  confirmUnconfirmedDrafts?: (count: number) => Promise<boolean>;
};

const PERMISSION_CODES = new Set(['authentication_required', 'trip_not_found_or_forbidden']);
const CONNECTION_CODES = new Set(['remote_trip_sync_failed']);

/** 불러오기 실패 원인. 서버 코드가 없는 오류(네트워크 끊김 등)와 일반 실패 코드는 연결 문제로 본다. */
export function classifySettlementPrecheckError(error: unknown): SettlementPrecheckFailureCause {
  const candidate = error && typeof error === 'object' ? error as { name?: unknown; code?: unknown } : undefined;
  if (candidate?.name !== 'RemoteTripSyncError' || typeof candidate.code !== 'string') return 'connection';
  if (PERMISSION_CODES.has(candidate.code)) return 'permission';
  if (CONNECTION_CODES.has(candidate.code)) return 'connection';
  return 'other';
}

export function settlementPrecheckNoticeMessage(notice: SettlementPrecheckNotice): { title: string; body: string } {
  switch (notice.kind) {
    case 'pending':
      if (notice.pending === 'drafts') return { title: '아직 저장되지 않은 지출이 있어요', body: '초안 검토에서 저장한 뒤 다시 눌러 주세요.' };
      if (notice.pending === 'expense-busy') return { title: '지출을 저장하는 중이에요', body: '끝난 뒤 다시 눌러 주세요.' };
      return { title: '저장 중인 변경이 있어요', body: '저장이 끝난 뒤 다시 눌러 주세요.' };
    case 'unconfirmed': return { title: '처리됐는지 확인하지 못했어요', body: '연결을 확인한 뒤 여행을 다시 열어 확인해 주세요.' };
    case 'changed': return { title: '지출이 바뀌어 금액을 새로 계산했어요', body: '바뀐 금액을 확인하고 다시 눌러 주세요.' };
    case 'timeout': return { title: '서버 응답이 늦어요', body: '인터넷 연결을 확인하고 잠시 뒤 다시 눌러 주세요.' };
    case 'load-failed':
      if (notice.cause === 'permission') {
        return { title: '이 여행을 확인할 수 없어요', body: '로그인이 풀렸거나, 여행이 삭제됐거나, 모임에서 빠졌을 수 있어요.' };
      }
      if (notice.cause === 'connection') {
        return { title: '최신 지출을 확인하지 못했어요', body: '인터넷 연결을 확인하고 다시 눌러 주세요.' };
      }
      return { title: '최신 지출을 확인하지 못했어요', body: '잠시 뒤 다시 눌러 주세요.' };
  }
}

const TIMED_OUT = Symbol('timeout');

function pendingKind(value: boolean | SettlementPendingKind | null | undefined): SettlementPendingKind | null {
  if (value === true) return 'saving';
  return value ? value : null;
}

export async function runSettlementPrecheckFlow<S extends { expenses: readonly ExpenseInput[] }>(
  deps: SettlementPrecheckFlowDeps<S>,
): Promise<SettlementPrecheckFlowOutcome<S>> {
  // 1. 보내는 중이면 비교하지 않고 멈춤(저장 중인 수정은 아직 화면·서버 어느 쪽에도 없을 수 있음)
  const pendingBefore = pendingKind(deps.hasPendingOps());
  if (pendingBefore) {
    deps.notify({ kind: 'pending', pending: pendingBefore });
    return { status: 'stopped', reason: 'pending' };
  }
  // 2. 불러오기(시간 제한)
  let timer: ReturnType<typeof setTimeout> | undefined;
  let loaded: S | typeof TIMED_OUT;
  try {
    loaded = await Promise.race([
      deps.load(),
      new Promise<typeof TIMED_OUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMED_OUT), deps.timeoutMs ?? SETTLEMENT_PRECHECK_TIMEOUT_MS);
      }),
    ]);
  } catch (error) {
    if (!deps.isCurrent()) return { status: 'stopped', reason: 'stale' };
    deps.notify({ kind: 'load-failed', cause: classifySettlementPrecheckError(error) });
    return { status: 'stopped', reason: 'load-failed' };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
  if (!deps.isCurrent()) return { status: 'stopped', reason: 'stale' };
  if (loaded === TIMED_OUT) {
    deps.notify({ kind: 'timeout' });
    return { status: 'stopped', reason: 'timeout' };
  }
  const snapshot = loaded;
  // 3. 누른 순간 화면(기준)과 비교. 다르면 반영(사진은 기다리지 않음) + 안내 후 멈춤
  const result = compareSettlementInputs(deps.baseline.members, deps.baseline.expenses, snapshot.expenses);
  if (result.status !== 'same') {
    try {
      const applying = deps.apply(snapshot);
      if (applying && typeof applying.then === 'function') applying.then(undefined, () => { /* 다음 동기화가 다시 맞춤 */ });
    } catch {
      // 반영이 실패해도 멈춘다. 다음 동기화가 다시 맞춘다.
    }
    deps.notify({ kind: 'changed' });
    return { status: 'stopped', reason: 'changed' };
  }
  // 4. 불러오는 사이 새로 보내기 시작한 변경이 있으면 멈춤
  const pendingAfter = pendingKind(deps.hasPendingOps());
  if (pendingAfter) {
    deps.notify({ kind: 'pending', pending: pendingAfter });
    return { status: 'stopped', reason: 'pending' };
  }
  // 5. "서버 반영 미확인" 초안은 멈추지 않고 개수를 알려 계속할지 묻는다(취소면 멈춤)
  const unconfirmed = deps.unconfirmedDraftCount?.() ?? 0;
  if (unconfirmed > 0 && deps.confirmUnconfirmedDrafts) {
    const proceed = await deps.confirmUnconfirmedDrafts(unconfirmed);
    if (!deps.isCurrent()) return { status: 'stopped', reason: 'stale' };
    if (!proceed) return { status: 'stopped', reason: 'cancelled' };
  }
  return { status: 'proceed', snapshot };
}

// 261222_50: 정산 요청·완료 RPC가 실패했을 때 결과 확인.
// 연결 오류(응답만 끊겼을 수 있음)면 "실패"라고 단정하지 않는다. 다시 불러와 서버에 반영됐으면 applied,
// 불러오기도 실패·시간 초과면 unconfirmed. 서버가 반영 안 됐다고 보여 주거나 권한·그 밖 오류면 failed(기존 안내).
// 자동으로 다시 보내지 않는다. reload는 읽기만 한다.
export type SettlementRpcFailureResolution<R> =
  | { status: 'applied'; reloaded: R }
  | { status: 'unconfirmed' }
  | { status: 'failed'; reloaded?: R }
  | { status: 'stale' };

export async function resolveSettlementRpcFailure<R>(args: {
  error: unknown;
  /** 서버 상태 다시 불러오기(+화면 반영). 결과 확인용 */
  reload: () => Promise<R>;
  /** 다시 불러온 서버 상태에 이번 요청·완료가 반영됐는지 */
  isApplied: (reloaded: R) => boolean;
  isCurrent: () => boolean;
  timeoutMs?: number;
}): Promise<SettlementRpcFailureResolution<R>> {
  const connection = classifySettlementPrecheckError(args.error) === 'connection';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let reloaded: R | typeof TIMED_OUT;
  try {
    reloaded = await Promise.race([
      args.reload(),
      new Promise<typeof TIMED_OUT>((resolve) => {
        timer = setTimeout(() => resolve(TIMED_OUT), args.timeoutMs ?? SETTLEMENT_PRECHECK_TIMEOUT_MS);
      }),
    ]);
  } catch {
    if (!args.isCurrent()) return { status: 'stale' };
    return connection ? { status: 'unconfirmed' } : { status: 'failed' };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
  if (!args.isCurrent()) return { status: 'stale' };
  if (reloaded === TIMED_OUT) return connection ? { status: 'unconfirmed' } : { status: 'failed' };
  if (connection && args.isApplied(reloaded)) return { status: 'applied', reloaded };
  return { status: 'failed', reloaded };
}

/** 261222_51: 응답이 끊긴 뒤 다시 불러오기에도 시간 제한. 넘으면 timeout(원래 작업은 뒤에서 계속될 수 있음) */
export async function settleWithin<T>(
  work: Promise<T>, timeoutMs: number = SETTLEMENT_PRECHECK_TIMEOUT_MS,
): Promise<{ status: 'done'; value: T } | { status: 'error'; error: unknown } | { status: 'timeout' }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work.then((value) => ({ status: 'done' as const, value }), (error: unknown) => ({ status: 'error' as const, error })),
      new Promise<{ status: 'timeout' }>((resolve) => { timer = setTimeout(() => resolve({ status: 'timeout' }), timeoutMs); }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** 정산 요청이 서버에 있는지: 진행 중 요청이 방금 보낸 입력 버전과 같으면 반영된 것 */
export function isSettlementRequestApplied(
  request: { inputVersion: number } | null | undefined, inputVersion: number,
): boolean {
  return Boolean(request && request.inputVersion === inputVersion);
}

/** 정산 완료가 서버에 반영됐는지: 완료 상태이고, 입력 버전이 보낸 값과 같고, 정산 버전이 올라감 */
export function isSettlementCompleteApplied(
  snapshot: { settledAt?: string; inputVersion: number; settlementVersion: number },
  inputVersion: number, expectedSettlementVersion: number,
): boolean {
  return Boolean(snapshot.settledAt) && snapshot.inputVersion === inputVersion
    && snapshot.settlementVersion > expectedSettlementVersion;
}
