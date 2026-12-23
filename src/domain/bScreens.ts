// B안 5화면(작업지시 261222_53)의 보이는 문구를 만드는 순수 함수. 정본 docs/02_디자인/B안_규격.md §8.
// 표시만 한다: 저장·정산 계산 규칙은 바꾸지 않는다(멤버별 낸 돈·쓴 돈은 calculateExpenseShares를 그대로 써서 더하기만).
// React Native import 금지 — node 단위 테스트(scripts/b-screens.test.mjs)에서 직접 읽는다.
import { calculateExpenseShares, type Expense, type Member } from './settlement.ts';
import type { TripActions, TripActionId } from './screenActions.ts';

const SEOUL_TIME_ZONE = 'Asia/Seoul';
const DAY_MS = 86_400_000;

type YMD = { year: number; month: number; day: number; utc: number };

/** "2026. 10. 16. - 2026. 10. 18." → 시작·끝 (못 읽으면 null) */
export function parseTripDays(dateRange: string): { start: YMD; end: YMD } | null {
  const dates = [...dateRange.matchAll(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\./g)].map((match) => {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    return { year, month, day, utc: Date.UTC(year, month - 1, day) };
  });
  if (dates.length === 0) return null;
  const start = dates[0];
  const end = dates[1] ?? dates[0];
  if (end.utc < start.utc) return null;
  return { start, end };
}

function seoulTodayUtc(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: SEOUL_TIME_ZONE, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now);
  const part = (type: 'year' | 'month' | 'day') => Number(parts.find((value) => value.type === type)?.value);
  return Date.UTC(part('year'), part('month') - 1, part('day'));
}

const ORDINAL_DAY = ['첫날', '둘째 날', '셋째 날', '넷째 날', '다섯째 날', '여섯째 날', '일곱째 날', '여덟째 날', '아홉째 날', '열째 날'];
const COUNT_WORD = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const WEEKDAY = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

/** 1 → 첫날, 2 → 둘째 날 … (11부터 "11일째") */
export function ordinalDay(n: number): string {
  return ORDINAL_DAY[n - 1] ?? `${n}일째`;
}

/** 한/두/세… (10 넘으면 숫자) */
export function countWord(n: number): string {
  return n >= 1 && n <= 10 ? COUNT_WORD[n] : String(n);
}

const won = (amount: number) => `${new Intl.NumberFormat('ko-KR').format(amount)}원`;

/** 이름 뒤 이/가 (한글이 아니면 "이(가)") */
export function withSubject(name: string): string {
  const last = name.trim().charCodeAt(name.trim().length - 1);
  if (!(last >= 0xac00 && last <= 0xd7a3)) return `${name}이(가)`;
  return (last - 0xac00) % 28 > 0 ? `${name}이` : `${name}가`;
}

export type TripMoment = 'planned' | 'inProgress' | 'ended';

/** 여행 상태: 끝·정산 표시가 있으면 끝, 시작 표시가 있으면 여행 중, 아니면 날짜와 오늘로 (홈 제목용) */
export function tripMoment(trip: { dateRange: string; startedAt?: string; endedAt?: string; settledAt?: string }, now: Date): TripMoment {
  if (trip.settledAt || trip.endedAt) return 'ended';
  if (trip.startedAt) return 'inProgress';
  const days = parseTripDays(trip.dateRange);
  if (!days) return 'planned';
  const today = seoulTodayUtc(now);
  if (today < days.start.utc) return 'planned';
  if (today <= days.end.utc) return 'inProgress';
  return 'ended';
}

/** "11월 27일 금요일, 2박 3일" (당일이면 "당일치기") */
export function tripPlanLine(dateRange: string): string | null {
  const days = parseTripDays(dateRange);
  if (!days) return null;
  const weekday = WEEKDAY[new Date(days.start.utc).getUTCDay()];
  const nights = Math.round((days.end.utc - days.start.utc) / DAY_MS);
  return `${days.start.month}월 ${days.start.day}일 ${weekday}, ${nights === 0 ? '당일치기' : `${nights}박 ${nights + 1}일`}`;
}

/** 규격 8-1 홈 제목·설명 */
export function homeHeadline(
  trip: { name: string; dateRange: string; startedAt?: string; endedAt?: string; settledAt?: string },
  photoCount: number,
  total: number,
  now: Date,
): { title: string; meta: string } {
  const moment = tripMoment(trip, now);
  const days = parseTripDays(trip.dateRange);
  const spent = `사진 ${photoCount}장, ${won(total)}`;
  if (moment === 'planned') {
    const plan = tripPlanLine(trip.dateRange) ?? trip.dateRange;
    if (!days) return { title: trip.name, meta: plan };
    const left = Math.round((days.start.utc - seoulTodayUtc(now)) / DAY_MS);
    if (left > 0) return { title: `${trip.name}까지 ${left}일`, meta: plan };
    if (left === 0) return { title: `${trip.name}, 오늘 떠나요`, meta: plan };
    return { title: trip.name, meta: plan };
  }
  if (moment === 'inProgress' && days) {
    const length = Math.round((days.end.utc - days.start.utc) / DAY_MS) + 1;
    const index = Math.round((seoulTodayUtc(now) - days.start.utc) / DAY_MS);
    if (length > 1 && index >= 0 && index < length) {
      const label = index === length - 1 ? '마지막 날' : ORDINAL_DAY[index] ?? `${index + 1}일째`;
      return { title: `${trip.name}, ${label}`, meta: spent };
    }
  }
  return { title: trip.name, meta: spent };
}

/** 규격 8-2: "총무 {이름}, {이름 이름 이름}" — 6명부터 앞 세 명 뒤 "외 N명" */
export function tripPeopleLine(names: string[], treasurerName: string | undefined): string {
  const others = treasurerName ? names.filter((name, index) => index !== names.indexOf(treasurerName)) : names;
  const total = others.length + (treasurerName ? 1 : 0);
  const shown = total >= 6 ? `${others.slice(0, 3).join(' ')} 외 ${others.length - 3}명` : others.join(' ');
  if (!treasurerName) return shown;
  return shown ? `총무 ${treasurerName}, ${shown}` : `총무 ${treasurerName}`;
}

/** 규격 8-2 지출 줄 둘째 줄: "{낸 사람} 냄, {나눈 사람}" */
export function expenseSplitLine(payerName: string, participantNames: string[], memberNames: string[]): string {
  const left = memberNames.filter((name) => !participantNames.includes(name));
  let split: string;
  if (participantNames.length === 1) split = `${participantNames[0]} 혼자 몫`;
  else if (memberNames.length > 1 && left.length === 0) split = '모두 함께';
  else if (left.length === 1 && participantNames.length > 1) split = `${left[0]} 빼고`;
  else split = participantNames.join(', ');
  return `${payerName} 냄, ${split}`;
}

/** 규격 8-8: 한 사람 몫 ("한 사람 43,387원", 안 나누어떨어지면 "한 사람 약 43,387원") */
export function perPersonLine(amount: number, count: number): string | null {
  if (!Number.isSafeInteger(amount) || amount <= 0 || count <= 0) return null;
  const base = Math.floor(amount / count);
  return amount % count === 0 ? `한 사람 ${won(base)}` : `한 사람 약 ${won(base)}`;
}

/** 규격 8-10: "세 번만 보내면 {여행}에서 쓴 1,301,600원이 모두 정리돼요" */
export function settlementNoteLine(transferCount: number, tripName: string, total: number): string {
  return `${countWord(transferCount)} 번만 보내면 ${tripName}에서 쓴 ${won(total)}이 모두 정리돼요`;
}

/** 규격 8-10 요청한 뒤: "세 번 중 두 번 확인됐어요" */
export function transferProgressLine(done: number, total: number): string {
  if (done >= total) return `${countWord(total)} 번 모두 확인됐어요`;
  if (done === 0) return `${countWord(total)} 번 중 아직 확인된 송금이 없어요`;
  return `${countWord(total)} 번 중 ${countWord(done)} 번 확인됐어요`;
}

/** 규격 8-10 정산 완료: "10월 20일 정산을 마쳤어요" (서울 날짜) */
export function settledOnLine(settledAt: string): string {
  const date = new Date(settledAt);
  if (Number.isNaN(date.getTime())) return '정산을 마쳤어요';
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: SEOUL_TIME_ZONE, month: 'numeric', day: 'numeric' }).formatToParts(date);
  const part = (type: 'month' | 'day') => parts.find((value) => value.type === type)?.value;
  return `${part('month')}월 ${part('day')}일 정산을 마쳤어요`;
}

/** 규격 8-10 표: 멤버별 낸 돈·쓴 돈·차이 (표시만. 쓴 돈은 calculateExpenseShares 그대로) */
export function memberPaidUsed(members: Member[], expenses: Expense[]): { id: string; name: string; paid: number; used: number; diff: number }[] {
  const paid = new Map(members.map((member) => [member.id, 0]));
  const used = new Map(members.map((member) => [member.id, 0]));
  for (const expense of expenses) {
    if (paid.has(expense.payerId)) paid.set(expense.payerId, paid.get(expense.payerId)! + expense.amount);
    const shares = calculateExpenseShares(expense.amount, expense.participantIds, members);
    for (const [id, share] of Object.entries(shares)) used.set(id, (used.get(id) ?? 0) + share);
  }
  return members.map((member) => {
    const p = paid.get(member.id) ?? 0;
    const u = used.get(member.id) ?? 0;
    return { id: member.id, name: member.name, paid: p, used: u, diff: p - u };
  });
}

/**
 * 규격 8-2 아래 버튼 줄 자리: tripDetailActions 결과를 자리만 나눈다(조건은 그대로).
 * 왼쪽 = 빠른 메뉴의 정산(없으면 내기), 오른쪽 = 사진 추가, 나머지 빠른 메뉴는 본문 작은 글자 버튼 줄.
 */
export function tripBarSlots(actions: Pick<TripActions, 'quick'>): { left: TripActions['quick'][number] | null; rest: TripActions['quick'] } {
  const pick = (id: TripActionId) => actions.quick.find((item) => item.id === id);
  const left = pick('openSettlement') ?? pick('bet') ?? null;
  return { left, rest: actions.quick.filter((item) => item !== left) };
}

/** 규격 8-8 지출 상세: "남는 2원은 민지, 도윤이 1원씩 더 내요" (나누어떨어지면 null). 몫은 calculateExpenseShares 그대로 */
export function remainderLine(amount: number, participantIds: string[], members: Member[]): string | null {
  const shares = calculateExpenseShares(amount, participantIds, members);
  const values = Object.values(shares);
  if (values.length === 0) return null;
  const base = Math.min(...values);
  const extra = members.filter((member) => shares[member.id] !== undefined && shares[member.id] > base).map((member) => member.name);
  if (extra.length === 0) return null;
  const names = extra.join(', ');
  return `남는 ${extra.length}원은 ${withSubject(names)} 1원씩 더 내요`;
}

/** 여행 탭 머리 설명 (규격 8-4): "네 번의 여행, 3,092,100원". 10번부터 숫자 "12번의 여행" */
export function tripCountLine(count: number, total: number): string {
  const times = count >= 1 && count < 10 ? `${countWord(count)} 번` : `${count}번`;
  return `${times}의 여행, ${won(total)}`;
}

/** 여행 상태 한 낱말 (규격 8-4 여행 줄): 옛 표기(정산완료·진행중·정산대기)를 띄어 쓴 말로 */
export function tripStatusWord(status: string): string {
  return status.replace('정산완료', '정산 완료').replace('진행중', '여행 중').replace('정산대기', '정산 대기');
}

/** 이전 진행 (규격 8-14): "사진 24장 중 11장" + 막대 비율(0~1) */
export function migrationProgress(done: number, total: number): { line: string; ratio: number } {
  const safeTotal = Math.max(0, total);
  const safeDone = Math.min(Math.max(0, done), safeTotal);
  return { line: `사진 ${safeTotal}장 중 ${safeDone}장`, ratio: safeTotal ? safeDone / safeTotal : 0 };
}

/**
 * 상태바 글자색 (1단계 캡처 피드백 3). 사진 밝기는 네이티브 모듈 없이 잴 수 없어서, 사진 위쪽에 늘 까는
 * 그늘(PHOTO_TOP_SHADE 검정 .60 → .55 → 0, 261223_56)을 근거로 쓴다: 사진·하늘이 상태바 전체 밑에 있으면 늘 밝은 글자.
 * 펼침 두 칸('left')은 오른쪽 시스템 아이콘이 테마 바탕 위라 테마 색을 따른다.
 */
export type PhotoUnderStatusBar = 'none' | 'full' | 'left';
export function statusBarStyleFor(themeStyle: 'light' | 'dark', under: PhotoUnderStatusBar): 'light' | 'dark' {
  return under === 'full' ? 'light' : themeStyle;
}

const WORD_JOINER = '\u2060';
const HANGUL = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7A3]/;

/**
 * 261223_55 (점검 2 "단어 중간 줄바꿈"): 안드로이드는 한글을 글자마다 끊는다("6/자리", "정리돼/요").
 * 붙어 있는 두 글자 중 하나라도 한글이면 사이에 WORD JOINER(보이지 않음)를 넣어 띄어쓰기에서만 줄이 바뀌게 한다.
 * 한 줄보다 긴 낱말은 기기가 알아서 끊는다. 보이는 글자·읽어 주는 글은 같다.
 */
export function keepKoreanWords(text: string): string {
  if (!HANGUL.test(text)) return text;
  let out = '';
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    out += char;
    if (next !== undefined && !/\s/.test(char) && !/\s/.test(next) && next !== WORD_JOINER && char !== WORD_JOINER && (HANGUL.test(char) || HANGUL.test(next))) out += WORD_JOINER;
  }
  return out;
}
