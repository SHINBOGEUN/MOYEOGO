import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifySettlementDrafts,
  classifySettlementPrecheckError,
  unconfirmedDraftsConfirmMessage,
  isSettlementCompleteApplied,
  isSettlementRequestApplied,
  resolveSettlementRpcFailure,
  runSettlementPrecheckFlow,
  settlementPrecheckNoticeMessage,
  settleWithin,
  SETTLEMENT_PRECHECK_TIMEOUT_MS,
} from '../src/domain/settlementPrecheckFlow.ts';

const members = [{ id: 'm1', name: 'A' }, { id: 'm2', name: 'B' }];
const expenses = [{ id: 'e1', title: '숙소', amount: 50000, payerId: 'm1', participantIds: ['m1', 'm2'] }];
const baseline = { members, expenses };
const sameSnapshot = { inputVersion: 7, expenses: [{ ...expenses[0] }] };
const changedSnapshot = { inputVersion: 8, expenses: [{ ...expenses[0] }, { id: 'e2', amount: 20000, payerId: 'm2', participantIds: ['m1', 'm2'] }] };

function remoteError(code) {
  const error = new Error(code);
  error.name = 'RemoteTripSyncError';
  error.code = code;
  return error;
}

// 호출 순서를 기록하는 가짜 의존성
function makeDeps(overrides = {}) {
  const log = [];
  const deps = {
    baseline,
    hasPendingOps: () => { log.push('pending?'); return false; },
    load: async () => { log.push('load'); return sameSnapshot; },
    isCurrent: () => true,
    apply: (snapshot) => { log.push(`apply:${snapshot.inputVersion}`); },
    notify: (notice) => { log.push(`notify:${notice.kind}${notice.cause ? `:${notice.cause}` : ''}`); },
    ...overrides,
  };
  return { deps, log };
}

test('순서: 보내는 중 검사 → 불러오기 → 다시 검사 → 진행 (서버 입력 버전을 돌려줌)', async () => {
  const { deps, log } = makeDeps();
  const outcome = await runSettlementPrecheckFlow(deps);
  assert.deepEqual(log, ['pending?', 'load', 'pending?']);
  assert.equal(outcome.status, 'proceed');
  assert.equal(outcome.snapshot.inputVersion, 7);
});

test('보내는 중이면 불러오기·비교 없이 멈춤', async () => {
  const { deps, log } = makeDeps({ hasPendingOps: () => { log.push('pending?'); return true; } });
  const outcome = await runSettlementPrecheckFlow(deps);
  assert.deepEqual(outcome, { status: 'stopped', reason: 'pending' });
  assert.deepEqual(log, ['pending?', 'notify:pending']);
});

test('상황 1: 불러오는 사이 보내기 시작한 변경이 생기면 진행하지 않음', async () => {
  let pending = false;
  const { deps, log } = makeDeps({
    hasPendingOps: () => { log.push('pending?'); return pending; },
    load: async () => { log.push('load'); pending = true; return sameSnapshot; },
  });
  const outcome = await runSettlementPrecheckFlow(deps);
  assert.deepEqual(outcome, { status: 'stopped', reason: 'pending' });
  assert.deepEqual(log, ['pending?', 'load', 'pending?', 'notify:pending']);
});

test('상황 2: 확인창이 떠 있는 사이 서버 지출이 바뀌면(이 기기에 이미 반영됐어도) 기준과 달라 멈추고 새 금액 안내', async () => {
  // 기준 = 확인창을 띄운 순간의 지출. 앱 최신값이 서버와 같아져도 비교는 기준으로 한다.
  const { deps, log } = makeDeps({ load: async () => { log.push('load'); return changedSnapshot; } });
  const outcome = await runSettlementPrecheckFlow(deps);
  assert.deepEqual(outcome, { status: 'stopped', reason: 'changed' });
  assert.deepEqual(log, ['pending?', 'load', 'apply:8', 'notify:changed']);
});

test('바뀌었을 때 반영(사진 내려받기)이 끝나길 기다리지 않고 바로 안내', async () => {
  const never = new Promise(() => {});
  const { deps, log } = makeDeps({
    load: async () => changedSnapshot,
    apply: () => { log.push('apply'); return never; },
  });
  const outcome = await runSettlementPrecheckFlow(deps);
  assert.equal(outcome.reason, 'changed');
  assert.deepEqual(log, ['pending?', 'apply', 'notify:changed']);
});

test('반영이 실패해도 멈추고 안내 (거부된 약속도 삼킴)', async () => {
  const { deps, log } = makeDeps({
    load: async () => changedSnapshot,
    apply: () => Promise.reject(new Error('photo')),
  });
  const outcome = await runSettlementPrecheckFlow(deps);
  assert.equal(outcome.reason, 'changed');
  assert.ok(log.includes('notify:changed'));
  const throwing = makeDeps({ load: async () => changedSnapshot, apply: () => { throw new Error('x'); } });
  assert.equal((await runSettlementPrecheckFlow(throwing.deps)).reason, 'changed');
});

test('시간 제한: 응답이 없으면 정해진 시간 뒤 안내하고 끝남(버튼 풀림)', async () => {
  const { deps, log } = makeDeps({ load: () => new Promise(() => {}), timeoutMs: 20 });
  const started = Date.now();
  const outcome = await runSettlementPrecheckFlow(deps);
  assert.deepEqual(outcome, { status: 'stopped', reason: 'timeout' });
  assert.ok(Date.now() - started >= 15);
  assert.deepEqual(log, ['pending?', 'notify:timeout']);
  assert.equal(typeof SETTLEMENT_PRECHECK_TIMEOUT_MS, 'number');
  assert.ok(SETTLEMENT_PRECHECK_TIMEOUT_MS > 0);
});

test('실패 원인별 안내: 연결 / 권한 / 그 밖', async () => {
  const cases = [
    [new TypeError('Network request failed'), 'connection'],
    [remoteError('remote_trip_sync_failed'), 'connection'],
    [remoteError('trip_not_found_or_forbidden'), 'permission'],
    [remoteError('authentication_required'), 'permission'],
    [remoteError('invalid_sync_snapshot'), 'other'],
  ];
  for (const [error, cause] of cases) {
    assert.equal(classifySettlementPrecheckError(error), cause);
    const { deps, log } = makeDeps({ load: async () => { throw error; } });
    const outcome = await runSettlementPrecheckFlow(deps);
    assert.deepEqual(outcome, { status: 'stopped', reason: 'load-failed' });
    assert.deepEqual(log, ['pending?', `notify:load-failed:${cause}`]);
  }
  const titles = new Set(['connection', 'permission', 'other']
    .map((cause) => JSON.stringify(settlementPrecheckNoticeMessage({ kind: 'load-failed', cause }))));
  assert.equal(titles.size, 3);
  assert.match(settlementPrecheckNoticeMessage({ kind: 'load-failed', cause: 'connection' }).body, /인터넷/);
  assert.doesNotMatch(settlementPrecheckNoticeMessage({ kind: 'load-failed', cause: 'permission' }).body, /인터넷/);
});

test('화면을 옮기면(isCurrent=false) 조용히 멈춤: 반영·안내 없음', async () => {
  const { deps, log } = makeDeps({ load: async () => changedSnapshot, isCurrent: () => false });
  const outcome = await runSettlementPrecheckFlow(deps);
  assert.deepEqual(outcome, { status: 'stopped', reason: 'stale' });
  assert.deepEqual(log, ['pending?']);
});

// 261222_50 R1: 새 지출 초안 저장·제출 중이거나 못 보낸 초안이 있으면 멈춤
test('261222_50: 지출 초안 저장·제출 중이면 불러오기 전에 멈추고 "저장하는 중" 안내', async () => {
  const notices = [];
  const { deps, log } = makeDeps({
    hasPendingOps: () => { log.push('pending?'); return 'expense-busy'; },
    notify: (notice) => { notices.push(notice); },
  });
  const outcome = await runSettlementPrecheckFlow(deps);
  assert.deepEqual(outcome, { status: 'stopped', reason: 'pending' });
  assert.deepEqual(log, ['pending?']);
  assert.deepEqual(notices, [{ kind: 'pending', pending: 'expense-busy' }]);
  const message = settlementPrecheckNoticeMessage(notices[0]);
  assert.match(`${message.title} ${message.body}`, /지출을 저장하는 중이에요/);
  assert.match(message.body, /끝난 뒤 다시 눌러 주세요/);
});

test('261222_50: 저장·재제출할 수 있는 초안이 있으면 멈추고 "초안 검토에서 저장한 뒤" 안내 (불러오는 사이 생겨도)', async () => {
  const before = makeDeps({ hasPendingOps: () => 'drafts' });
  const notices = [];
  before.deps.notify = (notice) => notices.push(notice);
  assert.deepEqual(await runSettlementPrecheckFlow(before.deps), { status: 'stopped', reason: 'pending' });
  assert.deepEqual(notices, [{ kind: 'pending', pending: 'drafts' }]);
  assert.deepEqual(settlementPrecheckNoticeMessage(notices[0]),
    { title: '아직 저장되지 않은 지출이 있어요', body: '초안 검토에서 저장한 뒤 다시 눌러 주세요.' });

  let drafts = false;
  const after = makeDeps({
    hasPendingOps: () => { after.log.push('pending?'); return drafts ? 'drafts' : null; },
    load: async () => { after.log.push('load'); drafts = true; return sameSnapshot; },
  });
  assert.deepEqual(await runSettlementPrecheckFlow(after.deps), { status: 'stopped', reason: 'pending' });
  assert.deepEqual(after.log, ['pending?', 'load', 'pending?', 'notify:pending']);
  // true(예전 값)는 저장 중으로 본다
  assert.equal(settlementPrecheckNoticeMessage({ kind: 'pending' }).title, '저장 중인 변경이 있어요');
});

// 261222_50 R2: 요청·완료 RPC 응답만 끊김 → 다시 불러와 확인
const connectionError = new TypeError('Network request failed');

test('261222_50: 연결 오류 뒤 다시 불러오니 서버에 반영돼 있으면 성공(applied)', async () => {
  const request = { requestId: 'r1', inputVersion: 7, transfers: [] };
  const sentRequest = await resolveSettlementRpcFailure({
    error: connectionError, reload: async () => request, isCurrent: () => true,
    isApplied: (loaded) => isSettlementRequestApplied(loaded, 7),
  });
  assert.deepEqual(sentRequest, { status: 'applied', reloaded: request });

  const settled = { settledAt: '2026-12-22T00:00:00Z', inputVersion: 7, settlementVersion: 4 };
  const completed = await resolveSettlementRpcFailure({
    error: remoteError('remote_trip_sync_failed'), reload: async () => settled, isCurrent: () => true,
    isApplied: (snapshot) => isSettlementCompleteApplied(snapshot, 7, 3),
  });
  assert.equal(completed.status, 'applied');
});

test('261222_50: 연결 오류 뒤 다시 불러오기도 실패·시간 초과면 unconfirmed + "처리됐는지 확인하지 못했어요"', async () => {
  const failed = await resolveSettlementRpcFailure({
    error: connectionError, reload: async () => { throw new TypeError('Network request failed'); },
    isApplied: () => true, isCurrent: () => true,
  });
  assert.deepEqual(failed, { status: 'unconfirmed' });
  const slow = await resolveSettlementRpcFailure({
    error: connectionError, reload: () => new Promise(() => {}), isApplied: () => true, isCurrent: () => true, timeoutMs: 20,
  });
  assert.deepEqual(slow, { status: 'unconfirmed' });
  assert.deepEqual(settlementPrecheckNoticeMessage({ kind: 'unconfirmed' }),
    { title: '처리됐는지 확인하지 못했어요', body: '연결을 확인한 뒤 여행을 다시 열어 확인해 주세요.' });
});

test('261222_50: 서버에 반영 안 됐거나 권한·그 밖 오류면 failed(기존 안내 유지), 자동 재요청 없음', async () => {
  let reloads = 0;
  const reload = async () => { reloads += 1; return null; };
  const notApplied = await resolveSettlementRpcFailure({
    error: connectionError, reload, isApplied: (loaded) => isSettlementRequestApplied(loaded, 7), isCurrent: () => true,
  });
  assert.deepEqual(notApplied, { status: 'failed', reloaded: null });
  // 권한 오류: 서버에 있어도 applied로 바꾸지 않음(기존 안내), 불러오기 실패해도 unconfirmed 아님
  const permission = await resolveSettlementRpcFailure({
    error: remoteError('trip_not_found_or_forbidden'), reload: async () => ({ inputVersion: 7 }),
    isApplied: () => true, isCurrent: () => true,
  });
  assert.equal(permission.status, 'failed');
  const other = await resolveSettlementRpcFailure({
    error: remoteError('sync_version_conflict'), reload: async () => { throw new Error('x'); },
    isApplied: () => true, isCurrent: () => true,
  });
  assert.deepEqual(other, { status: 'failed' });
  assert.equal(reloads, 1);
  const stale = await resolveSettlementRpcFailure({
    error: connectionError, reload: async () => ({}), isApplied: () => true, isCurrent: () => false,
  });
  assert.deepEqual(stale, { status: 'stale' });
});

test('261222_50: 반영 판정 — 요청은 입력 버전 일치, 완료는 완료 상태·입력 버전 일치·정산 버전 증가', () => {
  assert.equal(isSettlementRequestApplied(null, 7), false);
  assert.equal(isSettlementRequestApplied({ inputVersion: 6 }, 7), false);
  assert.equal(isSettlementCompleteApplied({ inputVersion: 7, settlementVersion: 4 }, 7, 3), false);
  assert.equal(isSettlementCompleteApplied({ settledAt: 'x', inputVersion: 8, settlementVersion: 4 }, 7, 3), false);
  assert.equal(isSettlementCompleteApplied({ settledAt: 'x', inputVersion: 7, settlementVersion: 3 }, 7, 3), false);
  assert.equal(isSettlementCompleteApplied({ settledAt: 'x', inputVersion: 7, settlementVersion: 4 }, 7, 3), true);
});

// 261222_50 (나): 초안 분류 — 저장·재제출 가능하면 멈춤, "서버 반영 미확인"만 있으면 개수 알리고 취소/계속
const unsent = { expense: { id: 'd1' } };
const resendable = { expense: { id: 'd2' }, submission: { commandId: 'c2', safeToResend: true } };
const unconfirmedDraft = (id) => ({ expense: { id }, submission: { commandId: `c-${id}`, safeToResend: false } });

test('261222_50 (나): 초안 분류 — 미제출·재제출 가능은 block, 미확인만이면 warn(개수), 섞이면 block', () => {
  assert.deepEqual(classifySettlementDrafts(undefined), { status: 'ok' });
  assert.deepEqual(classifySettlementDrafts([]), { status: 'ok' });
  assert.deepEqual(classifySettlementDrafts([unsent]), { status: 'block' });
  assert.deepEqual(classifySettlementDrafts([resendable]), { status: 'block' });
  assert.deepEqual(classifySettlementDrafts([unconfirmedDraft('a'), unconfirmedDraft('b')]), { status: 'warn', count: 2 });
  assert.deepEqual(classifySettlementDrafts([unconfirmedDraft('a'), resendable]), { status: 'block' });
  const message = unconfirmedDraftsConfirmMessage(2);
  assert.match(`${message.title} ${message.body}`, /저장됐는지 확인되지 않은 지출이 2건 있어요.*목록에 없으면 정산에서 빠져요/);
  assert.doesNotMatch(JSON.stringify(settlementPrecheckNoticeMessage({ kind: 'pending', pending: 'drafts' })), /지운/);
});

function draftDeps(drafts, answer, log) {
  return makeDeps({
    hasPendingOps: () => { log.push('pending?'); return classifySettlementDrafts(drafts).status === 'block' ? 'drafts' : null; },
    load: async () => { log.push('load'); return sameSnapshot; },
    unconfirmedDraftCount: () => { const check = classifySettlementDrafts(drafts); return check.status === 'warn' ? check.count : 0; },
    confirmUnconfirmedDrafts: async (count) => { log.push(`confirm:${count}`); return answer; },
    notify: (notice) => { log.push(`notify:${notice.kind}${notice.pending ? `:${notice.pending}` : ''}`); },
  }).deps;
}

test('261222_50 (나): 재제출 가능한 초안은 멈춤(확인창 없음)', async () => {
  const log = [];
  const outcome = await runSettlementPrecheckFlow(draftDeps([resendable], true, log));
  assert.deepEqual(outcome, { status: 'stopped', reason: 'pending' });
  assert.deepEqual(log, ['pending?', 'notify:pending:drafts']);
});

test('261222_50 (나): 미확인 초안만 있으면 N건 확인창 — 계속이면 진행, 취소면 멈춤', async () => {
  const drafts = [unconfirmedDraft('a'), unconfirmedDraft('b')];
  const goLog = [];
  const go = await runSettlementPrecheckFlow(draftDeps(drafts, true, goLog));
  assert.equal(go.status, 'proceed');
  assert.deepEqual(goLog, ['pending?', 'load', 'pending?', 'confirm:2']);
  const stopLog = [];
  const stop = await runSettlementPrecheckFlow(draftDeps(drafts, false, stopLog));
  assert.deepEqual(stop, { status: 'stopped', reason: 'cancelled' });
  assert.deepEqual(stopLog, ['pending?', 'load', 'pending?', 'confirm:2']);
});

test('261222_50 (나): 섞여 있으면(미확인+재제출 가능) 멈춤, 초안 없으면 묻지 않고 진행', async () => {
  const mixedLog = [];
  const mixed = await runSettlementPrecheckFlow(draftDeps([unconfirmedDraft('a'), unsent], true, mixedLog));
  assert.deepEqual(mixed, { status: 'stopped', reason: 'pending' });
  assert.deepEqual(mixedLog, ['pending?', 'notify:pending:drafts']);
  const noneLog = [];
  assert.equal((await runSettlementPrecheckFlow(draftDeps([], true, noneLog))).status, 'proceed');
  assert.deepEqual(noneLog, ['pending?', 'load', 'pending?']);
});

test('settleWithin: value, error, and timeout after the limit (261222_51)', async () => {
  assert.deepEqual(await settleWithin(Promise.resolve(3), 50), { status: 'done', value: 3 });
  const failed = await settleWithin(Promise.reject(new Error('x')), 50);
  assert.equal(failed.status, 'error');
  const started = Date.now();
  assert.deepEqual(await settleWithin(new Promise(() => {}), 30), { status: 'timeout' });
  assert.ok(Date.now() - started >= 25);
});