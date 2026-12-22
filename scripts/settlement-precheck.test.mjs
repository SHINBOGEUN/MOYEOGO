import assert from 'node:assert/strict';
import test from 'node:test';
import { compareSettlementInputs } from '../src/domain/settlementPrecheck.ts';

const members = [{ id: 'm1', name: 'A' }, { id: 'm2', name: 'B' }, { id: 'm3', name: 'C' }];
const local = [
  { id: 'e1', title: '숙소', amount: 90000, payerId: 'm1', participantIds: ['m1', 'm2', 'm3'], version: 1 },
  { id: 'e2', title: '저녁', amount: 30000, payerId: 'm2', participantIds: ['m1', 'm2'], version: 2 },
];

test('같으면 same (순서·참여자 순서 무관)', () => {
  const remote = [
    { ...local[1], participantIds: ['m2', 'm1'] },
    { ...local[0] },
  ];
  assert.deepEqual(compareSettlementInputs(members, local, remote), { status: 'same' });
});

test('금액이 다르면 changed (amounts·balances)', () => {
  const remote = [local[0], { ...local[1], amount: 40000 }];
  const result = compareSettlementInputs(members, local, remote);
  assert.equal(result.status, 'changed');
  assert.ok(result.differences.includes('amounts'));
  assert.ok(result.differences.includes('balances'));
});

test('결제자만 달라도 changed', () => {
  const remote = [local[0], { ...local[1], payerId: 'm1' }];
  assert.equal(compareSettlementInputs(members, local, remote).status, 'changed');
});

test('서버에서 지출이 빠졌으면(삭제 실패로 이 기기에만 남음) changed (expenses)', () => {
  const result = compareSettlementInputs(members, local, [local[0]]);
  assert.equal(result.status, 'changed');
  assert.ok(result.differences.includes('expenses'));
  assert.ok(result.differences.includes('balances'));
});

test('이 기기에서 지출이 빠졌으면 changed', () => {
  const result = compareSettlementInputs(members, [local[0]], local);
  assert.equal(result.status, 'changed');
  assert.ok(result.differences.includes('expenses'));
});

test('참여자가 다르면 changed (participants)', () => {
  const remote = [local[0], { ...local[1], participantIds: ['m1', 'm2', 'm3'] }];
  const result = compareSettlementInputs(members, local, remote);
  assert.equal(result.status, 'changed');
  assert.ok(result.differences.includes('participants'));
});

test('불러오기 실패면 load-failed', () => {
  assert.deepEqual(compareSettlementInputs(members, local, undefined), { status: 'load-failed' });
});

test('지출이 둘 다 없으면 same', () => {
  assert.deepEqual(compareSettlementInputs(members, [], []), { status: 'same' });
});
