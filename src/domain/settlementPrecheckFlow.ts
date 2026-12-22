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

export type SettlementPrecheckNotice =
  | { kind: 'pending' }
  | { kind: 'changed' }
  | { kind: 'timeout' }
  | { kind: 'load-failed'; cause: SettlementPrecheckFailureCause };

export type SettlementPrecheckFlowOutcome<S> =
  | { status: 'proceed'; snapshot: S }
  | { status: 'stopped'; reason: 'pending' | 'changed' | 'timeout' | 'load-failed' | 'stale' };

export type SettlementPrecheckFlowDeps<S extends { expenses: readonly ExpenseInput[] }> = {
  baseline: SettlementPrecheckBaseline;
  /** 이 여행에 서버로 보내는 중·저장 중인 변경이 있는지 */
  hasPendingOps: () => boolean;
  load: () => Promise<S>;
  /** 화면·계정이 그대로인지(바뀌었으면 조용히 멈춤) */
  isCurrent: () => boolean;
  /** 새 내용 반영. 금액은 바로, 사진 내려받기는 뒤에서(기다리지 않음) */
  apply: (snapshot: S) => void | Promise<void>;
  notify: (notice: SettlementPrecheckNotice) => void;
  timeoutMs?: number;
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
    case 'pending': return { title: '저장 중인 변경이 있어요', body: '저장이 끝난 뒤 다시 눌러 주세요.' };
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

export async function runSettlementPrecheckFlow<S extends { expenses: readonly ExpenseInput[] }>(
  deps: SettlementPrecheckFlowDeps<S>,
): Promise<SettlementPrecheckFlowOutcome<S>> {
  // 1. 보내는 중이면 비교하지 않고 멈춤(저장 중인 수정은 아직 화면·서버 어느 쪽에도 없을 수 있음)
  if (deps.hasPendingOps()) {
    deps.notify({ kind: 'pending' });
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
  if (deps.hasPendingOps()) {
    deps.notify({ kind: 'pending' });
    return { status: 'stopped', reason: 'pending' };
  }
  return { status: 'proceed', snapshot };
}
