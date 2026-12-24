// 261224_64a 여행 이름 줄 오른쪽 끝 표시 (D-day). 정본 docs/02_디자인/B안_규격.md 4-12.
// 표시만 한다: 저장 상태를 바꾸지 않고, 서버 조건·알림 계산(getTripDday)은 여기 말고 기존 것을 쓴다.
// '여행 중'·단계 판정은 tripInProgress.ts 그대로, 오늘 = 휴대폰 날짜(localDayValue).
// React Native import 금지 — scripts/trip-time-label.test.mjs가 직접 읽는다.
import { parseTripDays, ordinalDay } from './bScreens.ts';
import { isTripInProgressOn, localDayValue, tripDisplayPhase, type TripDayInput } from './tripInProgress.ts';

const DAY_MS = 86_400_000;

/** 보이는 글자(text)와 읽어 주는 말(a11y). 비우는 경우는 null */
export type TripTimeLabel = { text: string; a11y: string };

/**
 * 여행 이름 오른쪽 끝 글자 (4-12 표, 위에서부터 먼저 맞는 것 하나).
 * 정산 완료·종료·종료일 지남 → null / 일찍 시작 "여행 중" / 시작일 "첫째 날"(당일치기 "여행 중") /
 * 종료일 "마지막 날" / 그 밖 "둘째 날"… / 시작 전 "D-6"("6일 남음") / 날짜 못 읽음 "여행 중"·"예정".
 * `album: true`(모임 앨범 칸)면 며칠째 글자(첫째 날·마지막 날·둘째 날…)를 "여행 중"으로 줄인다.
 */
export function tripTimeLabel(trip: TripDayInput, now: Date, options: { album?: boolean } = {}): TripTimeLabel | null {
  if (trip.settledAt || trip.endedAt) return null;
  if (tripDisplayPhase(trip, now) === 'ended') return null;
  const inProgress = isTripInProgressOn(trip, now);
  const days = parseTripDays(trip.dateRange);
  if (!days) return same(inProgress ? '여행 중' : '예정'); // 10
  const today = localDayValue(now);
  const start = days.start.utc;
  const end = days.end.utc;
  if (today < start) {
    if (inProgress) return same('여행 중'); // 4 일찍 시작
    const left = Math.round((start - today) / DAY_MS);
    return { text: `D-${left}`, a11y: `${left}일 남음` }; // 9
  }
  if (start === end) return same('여행 중'); // 5·6 당일치기
  if (options.album) return same('여행 중');
  if (today === end) return { text: '마지막 날', a11y: '여행 마지막 날' }; // 7
  const word = ordinalDay(Math.round((today - start) / DAY_MS) + 1); // 5·8
  return { text: word, a11y: `여행 ${word}` };
}

/** 이름 + 표시 읽어 주기: "북한산 산행, 6일 남음" (표시 없으면 이름만) */
export function tripNameA11y(name: string, label: TripTimeLabel | null): string {
  return label ? `${name}, ${label.a11y}` : name;
}

function same(text: string): TripTimeLabel {
  return { text, a11y: text };
}
