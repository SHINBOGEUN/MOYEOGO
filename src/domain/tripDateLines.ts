// 261224_64a 여행 날짜·장소 두 줄 글자. 정본 docs/02_디자인/B안_규격.md 4-13.
// 올해 = 휴대폰 지역 날짜의 연도. 표시만 한다.
// React Native import 금지 — scripts/trip-date-lines.test.mjs가 직접 읽는다.
import { parseTripDays } from './bScreens.ts';

const DAY_MS = 86_400_000;
const WEEKDAY_SHORT = ['일', '월', '화', '수', '목', '금', '토'];

const weekdayOf = (utc: number) => WEEKDAY_SHORT[new Date(utc).getUTCDay()];

/**
 * 날짜 줄 (body): "10월 24일 토 — 25일 일, 1박 2일" / 달이 바뀌면 "10월 31일 토 — 11월 1일 일, 1박 2일" /
 * 당일치기 "11월 14일 토, 당일치기". 시작 연도가 올해가 아니면 앞에 "2025년 ", 중간에 해가 바뀌면 끝 날짜 앞에도 연도.
 * 읽지 못하면 저장된 글 그대로.
 */
export function tripDateLine(dateRange: string, now: Date): string {
  const days = parseTripDays(dateRange);
  if (!days) return dateRange;
  const { start, end } = days;
  const startText = `${start.year !== now.getFullYear() ? `${start.year}년 ` : ''}${start.month}월 ${start.day}일 ${weekdayOf(start.utc)}`;
  const nights = Math.round((end.utc - start.utc) / DAY_MS);
  if (nights === 0) return `${startText}, 당일치기`;
  const endText = end.year !== start.year
    ? `${end.year}년 ${end.month}월 ${end.day}일`
    : end.month !== start.month ? `${end.month}월 ${end.day}일` : `${end.day}일`;
  return `${startText} — ${endText} ${weekdayOf(end.utc)}, ${nights}박 ${nights + 1}일`;
}

/** 장소 줄: 지역과 상세 주소를 한 칸 띄고 잇는다(최대 2줄은 화면에서). 둘 다 없으면 null(줄을 뺀다) */
export function tripPlaceLine(destination: string | undefined, detailAddress: string | undefined): string | null {
  const text = [destination, detailAddress].map((part) => part?.trim() ?? '').filter(Boolean).join(' ');
  return text || null;
}

/**
 * 앨범 칸 날짜 (small): "10. 24 — 10. 25", 당일 "10. 24". 시작 연도가 올해가 아니면 "2025. 10. 24 — 10. 25",
 * 해가 바뀌면 끝에도 연도. 읽지 못하면 저장된 글 그대로.
 */
export function tripAlbumDateLine(dateRange: string, now: Date): string {
  const days = parseTripDays(dateRange);
  if (!days) return dateRange;
  const { start, end } = days;
  const startText = `${start.year !== now.getFullYear() ? `${start.year}. ` : ''}${start.month}. ${start.day}`;
  if (end.utc === start.utc) return startText;
  return `${startText} — ${end.year !== start.year ? `${end.year}. ` : ''}${end.month}. ${end.day}`;
}

/** 앨범 칸 장소 (muted): 지역만. 없으면 null */
export function tripAlbumPlaceLine(destination: string | undefined): string | null {
  return destination?.trim() || null;
}
