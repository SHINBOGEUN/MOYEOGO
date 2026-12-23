import assert from 'node:assert/strict';
import test from 'node:test';
import { isTripInProgressOn, localDayValue, msUntilNextLocalDay, tripDisplayPhase } from '../src/domain/tripInProgress.ts';
import { getTripPhase } from '../src/domain/tripLifecycle.ts';
import { homeActions, tripDetailActions } from '../src/domain/screenActions.ts';

// 휴대폰 지역 시각 정오
const day = (y, m, d, h = 12, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s);
const range = '2026. 10. 16. - 2026. 10. 18.';
const trip = (extra = {}) => ({ dateRange: range, ...extra });

test('여행 중 판정: 시작일·종료일 당일 포함, 전날·다음날 아님', () => {
  assert.equal(isTripInProgressOn(trip(), day(2026, 10, 15)), false);
  assert.equal(isTripInProgressOn(trip(), day(2026, 10, 16)), true);
  assert.equal(isTripInProgressOn(trip(), day(2026, 10, 16, 0, 0, 1)), true);
  assert.equal(isTripInProgressOn(trip(), day(2026, 10, 18, 23, 59, 59)), true);
  assert.equal(isTripInProgressOn(trip(), day(2026, 10, 19)), false);
  assert.equal(isTripInProgressOn({ dateRange: '2026. 11. 27. - 2026. 11. 27.' }, day(2026, 11, 27)), true);
  assert.equal(tripDisplayPhase(trip(), day(2026, 10, 15)), 'planned');
  assert.equal(tripDisplayPhase(trip(), day(2026, 10, 19)), 'ended');
});

test('여행 중 판정: 조기 시작·조기 종료·정산 완료·종료일 지남', () => {
  const started = trip({ startedAt: '2026-10-10T00:00:00.000Z' });
  assert.equal(isTripInProgressOn(started, day(2026, 10, 10)), true, '시작 전 미리 시작');
  assert.equal(isTripInProgressOn(started, day(2026, 10, 18)), true);
  assert.equal(isTripInProgressOn(started, day(2026, 10, 19)), false, '종료일 지나면 종료 안 눌러도 아님');
  const ended = trip({ startedAt: 'x', endedAt: '2026-10-17T00:00:00.000Z' });
  assert.equal(isTripInProgressOn(ended, day(2026, 10, 17)), false, '조기 종료');
  assert.equal(tripDisplayPhase(ended, day(2026, 10, 17)), 'ended');
  assert.equal(isTripInProgressOn(trip({ settledAt: 'x' }), day(2026, 10, 17)), false, '정산 완료');
  assert.equal(isTripInProgressOn(trip({ startedAt: 'x', settledAt: 'x' }), day(2026, 10, 17)), false);
  // 날짜를 못 읽으면 저장 상태만
  assert.equal(isTripInProgressOn({ dateRange: '' }, day(2026, 10, 17)), false);
  assert.equal(isTripInProgressOn({ dateRange: '', startedAt: 'x' }, day(2026, 10, 17)), true);
});

test('날짜 값: 지역 자정에 바뀌고 다음 자정까지 시간이 맞음', () => {
  const before = day(2026, 12, 23, 23, 59, 59);
  const after = new Date(before.getTime() + 2000);
  assert.notEqual(localDayValue(before), localDayValue(after));
  assert.equal(localDayValue(after) - localDayValue(before), 86_400_000);
  assert.equal(localDayValue(day(2026, 12, 23, 0, 0, 0)), localDayValue(before));
  assert.equal(msUntilNextLocalDay(before), 1000);
  assert.equal(new Date(before.getTime() + msUntilNextLocalDay(before)).getDate(), 24);
  // 자정 넘기면 여행 중 판정이 바뀜
  const dayTrip = { dateRange: '2026. 12. 24. - 2026. 12. 24.' };
  assert.equal(isTripInProgressOn(dayTrip, before), false);
  assert.equal(isTripInProgressOn(dayTrip, after), true);
});

test('홈: 여러 여행이 겹치면 여행 중인 것 중 순서상 첫째', () => {
  const records = [
    trip({ endedAt: 'x' }),
    { dateRange: '2026. 11. 01. - 2026. 11. 02.' },
    trip(),
    trip({ startedAt: 'x' }),
  ];
  const states = (today) => records.map((item) => ({ phase: tripDisplayPhase(item, today), settled: Boolean(item.settledAt), expenseCount: 1 }));
  const during = homeActions({ groupCount: 1, hasHomeTrip: true, hasCover: true, trips: states(day(2026, 10, 17)) });
  assert.equal(during.primary, 'addExpense');
  assert.equal(during.tripIndex, 2);
  // 시작일 전: 미리 시작한 여행만 여행 중
  assert.equal(homeActions({ groupCount: 1, hasHomeTrip: true, hasCover: true, trips: states(day(2026, 10, 14)) }).tripIndex, 3);
  // 종료일 지남: 여행 중 없음 → 지금처럼 새 여행 만들기
  const after = homeActions({ groupCount: 1, hasHomeTrip: true, hasCover: true, trips: states(day(2026, 10, 19)) });
  assert.equal(after.primary, 'createTrip');
  assert.equal(after.tripIndex, 0);
});

test('버튼 조건은 저장 상태 그대로: 종료일 지나도 여행 종료·지출 추가·정산 가능', () => {
  const pastEnd = trip({ startedAt: 'x' });
  assert.equal(isTripInProgressOn(pastEnd, day(2026, 10, 25)), false);
  const actions = tripDetailActions({ phase: getTripPhase(pastEnd), settled: false, expenseCount: 2, canConfirmStart: false, canDeleteTrip: false });
  assert.equal(actions.primary.id, 'addExpense');
  assert.ok(actions.quick.some((item) => item.id === 'endTrip'));
  assert.ok(actions.quick.some((item) => item.id === 'openSettlement' && !item.disabled));
  // 저장 상태가 예정이어도 날짜가 여행 중이면 표시만 바뀌고 버튼(지출 추가·정산)은 지금과 같음
  const plannedByState = trip();
  assert.equal(isTripInProgressOn(plannedByState, day(2026, 10, 17)), true);
  assert.equal(getTripPhase(plannedByState), 'planned');
  const plannedActions = tripDetailActions({ phase: getTripPhase(plannedByState), settled: false, expenseCount: 1, canConfirmStart: false, canDeleteTrip: false });
  assert.equal(plannedActions.primary.id, 'addExpense');
  assert.ok(!plannedActions.quick.some((item) => item.id === 'endTrip'));
  // 판정 함수는 저장 값을 바꾸지 않음
  const snapshot = JSON.stringify(pastEnd);
  isTripInProgressOn(pastEnd, day(2026, 10, 25));
  tripDisplayPhase(pastEnd, day(2026, 10, 25));
  assert.equal(JSON.stringify(pastEnd), snapshot);
});
