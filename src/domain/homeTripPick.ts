// 261224 사용자 결정: 홈 큰 여행 고르기 (규격 B안_규격.md 8-1). 표시만, 저장 상태를 바꾸지 않는다.
// 모임 상세 큰 여행(orderGroupTrips, 8-7)과는 규칙이 달라(여행 중 여러 개는 목록 순서, 지난 여행은 종료일 기준,
// 예정은 시작일 오늘 이후·종료/정산 없음만) 따로 둔다.
// React Native import 금지 — scripts/home-trip-pick.test.mjs가 직접 읽는다.
import type { Trip } from './models';
import { parseTripDays } from './bScreens.ts';
import { isTripInProgressOn, localDayValue, tripDisplayPhase } from './tripInProgress.ts';

type PickInput = Pick<Trip, 'dateRange' | 'startedAt' | 'endedAt' | 'settledAt'>;

/**
 * 홈 큰 여행의 목록 안 번호 (없으면 -1). 순서:
 * 1) 여행 중(isTripInProgressOn, 휴대폰 날짜) — 여러 개면 목록 순서상 첫째
 * 2) 예정(tripDisplayPhase 'planned', 시작일 오늘 이후, endedAt·settledAt 없음) 중 시작일 가장 가까운 것
 * 3) 지난 여행 중 종료일 가장 늦은 것
 * 4) 날짜를 읽지 못한 여행(목록 순서상 첫째)
 * 같으면 목록 번호가 앞선 것(순서가 뒤집히지 않음).
 */
export function pickHomeTripIndex(trips: readonly PickInput[], now: Date): number {
  const active = trips.findIndex((trip) => isTripInProgressOn(trip, now));
  if (active >= 0) return active;
  const today = localDayValue(now);
  let planned = -1; let plannedStart = Infinity;
  let past = -1; let pastEnd = -Infinity;
  let unreadable = -1;
  trips.forEach((trip, index) => {
    const days = parseTripDays(trip.dateRange);
    if (!days) { if (unreadable < 0) unreadable = index; return; }
    const isPlanned = !trip.endedAt && !trip.settledAt && tripDisplayPhase(trip, now) === 'planned' && days.start.utc >= today;
    if (isPlanned) {
      if (days.start.utc < plannedStart) { planned = index; plannedStart = days.start.utc; }
    } else if (days.end.utc > pastEnd) { past = index; pastEnd = days.end.utc; }
  });
  if (planned >= 0) return planned;
  if (past >= 0) return past;
  return unreadable;
}
