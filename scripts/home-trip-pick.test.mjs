import assert from 'node:assert/strict';
import test from 'node:test';
import { pickHomeTripIndex } from '../src/domain/homeTripPick.ts';

const now = new Date(2026, 9, 17, 12);
const r = (a, b) => `2026. ${a}. - 2026. ${b}.`;
const going = { dateRange: r('10. 16', '10. 18') };
const soon = { dateRange: r('10. 20', '10. 21') };
const later = { dateRange: r('11. 1', '11. 2') };
const pastOld = { dateRange: r('8. 1', '8. 3') };
const pastNew = { dateRange: r('9. 1', '9. 5') };
const unreadable = { dateRange: '날짜 미정' };

test('여행 중이 예정보다 먼저', () => {
  assert.equal(pickHomeTripIndex([soon, going], now), 1);
});

test('여행 중이 여러 개면 목록 순서상 첫째', () => {
  const early = { dateRange: r('11. 1', '11. 2'), startedAt: 'x' };
  assert.equal(pickHomeTripIndex([pastNew, early, going], now), 1);
});

test('가장 가까운 예정, 오늘 시작은 여행 중', () => {
  assert.equal(pickHomeTripIndex([later, pastNew, soon], now), 2);
});

test('시작일이 미래여도 종료·정산한 여행은 예정 아님', () => {
  const endedEarly = { dateRange: r('10. 20', '10. 21'), endedAt: 'x' };
  const settled = { dateRange: r('10. 19', '10. 21'), settledAt: 'x' };
  assert.equal(pickHomeTripIndex([endedEarly, settled, later], now), 2);
  assert.equal(pickHomeTripIndex([pastNew, endedEarly], now), 1, '지난 여행 중 종료일 늦은 것');
});

test('예정 없으면 종료일 가장 늦은 지난 여행', () => {
  assert.equal(pickHomeTripIndex([pastOld, pastNew], now), 1);
});

test('날짜 못 읽는 여행은 맨 뒤', () => {
  assert.equal(pickHomeTripIndex([unreadable, pastOld], now), 1);
  assert.equal(pickHomeTripIndex([unreadable, { dateRange: '?' }], now), 0);
  assert.equal(pickHomeTripIndex([unreadable, { dateRange: '?', startedAt: 'x' }], now), 1, '시작 누름은 여행 중');
  assert.equal(pickHomeTripIndex([], now), -1);
});

test('같으면 목록 순서 그대로', () => {
  assert.equal(pickHomeTripIndex([later, soon, { ...soon }], now), 1);
  assert.equal(pickHomeTripIndex([pastNew, { ...pastNew }], now), 0);
});
