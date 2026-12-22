import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifySettlementPrecheckError,
  runSettlementPrecheckFlow,
  settlementPrecheckNoticeMessage,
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
