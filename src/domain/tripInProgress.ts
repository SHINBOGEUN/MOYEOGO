// 261223_57 '여행 중' 날짜 판정 (사용자 결정 261223). 화면 표시 값만 만든다:
// 저장된 상태(startedAt·endedAt·settledAt)를 바꾸지 않고, 버튼 권한·서버 조건은 여기 말고 getTripPhase(저장 상태)를 쓴다.
// 오늘 = 휴대폰 날짜(지역 시각 기준 달력 날짜), 시작일·종료일 포함.
// React Native import 금지 — node 단위 테스트(scripts/trip-in-progress.test.mjs)에서 직접 읽는다.

export type TripDayInput = { dateRange: string; startedAt?: string; endedAt?: string; settledAt?: string };
export type TripDisplayPhase = 'planned' | 'inProgress' | 'ended';

/** 휴대폰 지역 달력 날짜를 하나의 숫자로 (UTC 자정 ms). 같은 날이면 같은 값 */
export function localDayValue(now: Date): number {
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

/** 다음 지역 자정까지 남은 ms */
export function msUntilNextLocalDay(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(0, next.getTime() - now.getTime());
}

/** "2026. 10. 16. - 2026. 10. 18." → 시작·끝 날짜 값 (못 읽으면 null, 하나면 당일) */
function tripDayValues(dateRange: string): { start: number; end: number } | null {
  const dates = [...dateRange.matchAll(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\./g)]
    .map((match) => Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (dates.length === 0) return null;
  const start = dates[0];
  const end = dates[1] ?? dates[0];
  return end < start ? null : { start, end };
}

/**
 * 여행 중인가 (규칙 4개):
 * 1) '여행 종료'·정산 완료 → 아님  2) 종료일 지남 → 종료 안 눌러도 아님
 * 3) '여행 시작'을 누름(서버 자동 시작 포함) → 시작일 전이라도 여행 중  4) 오늘이 시작일~종료일 → 여행 중
 */
export function isTripInProgressOn(trip: TripDayInput, today: Date): boolean {
  if (trip.endedAt || trip.settledAt) return false;
  const days = tripDayValues(trip.dateRange);
  const todayValue = localDayValue(today);
  if (days && todayValue > days.end) return false;
  if (trip.startedAt) return true;
  return Boolean(days && todayValue >= days.start);
}

/** 화면 표시 단계: 여행 중 / 끝남(종료·정산·종료일 지남) / 예정 */
export function tripDisplayPhase(trip: TripDayInput, today: Date): TripDisplayPhase {
  if (isTripInProgressOn(trip, today)) return 'inProgress';
  if (trip.endedAt || trip.settledAt) return 'ended';
  const days = tripDayValues(trip.dateRange);
  return days && localDayValue(today) > days.end ? 'ended' : 'planned';
}
