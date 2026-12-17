// 여행 중 저녁 결제 확인 알림: 어느 날짜·몇 시에 예약할지 정하는 순수 함수 (설계 261217_결제_잊음방지 §1단계(a)).
// 시각은 기기 현지 시간. 예약 자체는 src/data/expenseReminder.ts.

export type ExpenseReminderAudience = 'treasurer' | 'all' | 'off';
export type ExpenseReminderHour = 20 | 21 | 22;
export type ExpenseReminderSettings = {
  audience: ExpenseReminderAudience;
  hour: ExpenseReminderHour;
  /** 권한 먼저 묻기 시트를 이 기기에서 이미 보였거나 넘긴 시각(ISO). 있으면 다시 묻지 않는다 */
  promptedAt?: string;
};

export const EXPENSE_REMINDER_HOURS: readonly ExpenseReminderHour[] = [20, 21, 22];
export const DEFAULT_EXPENSE_REMINDER_SETTINGS: ExpenseReminderSettings = { audience: 'treasurer', hour: 21 };
export const EXPENSE_REMINDER_KIND = 'expense_reminder';
const IDENTIFIER_PREFIX = 'expense-reminder:';
const MAX_DAYS_PER_TRIP = 31;
// iOS는 앱당 예약 알림 64개까지. 다른 알림 여유를 남긴다
const MAX_TOTAL = 60;
const TITLE_NAME_MAX = 14;

export type ExpenseReminderTrip = {
  groupId: string;
  id: string;
  name: string;
  dateRange: string;
  startedAt?: string;
  endedAt?: string;
  settledAt?: string;
  /** 이 기기 사용자가 이 여행의 총무인지 */
  isTreasurer: boolean;
};

export type ExpenseReminderPlan = {
  identifier: string;
  groupId: string;
  tripId: string;
  date: string;
  fireAt: Date;
  title: string;
  body: string;
};

type DayKey = { y: number; m: number; d: number };

const pad = (value: number) => String(value).padStart(2, '0');
const keyOf = ({ y, m, d }: DayKey) => `${y}-${pad(m)}-${pad(d)}`;
const dayIndex = ({ y, m, d }: DayKey) => Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
const fromIndex = (index: number): DayKey => {
  const date = new Date(index * 86_400_000);
  return { y: date.getUTCFullYear(), m: date.getUTCMonth() + 1, d: date.getUTCDate() };
};
const localDay = (date: Date): DayKey => ({ y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() });

export function parseExpenseReminderSettings(raw: string | null | undefined): ExpenseReminderSettings {
  if (!raw) return DEFAULT_EXPENSE_REMINDER_SETTINGS;
  try {
    const value = JSON.parse(raw) as Partial<ExpenseReminderSettings>;
    const audience = value.audience === 'treasurer' || value.audience === 'all' || value.audience === 'off'
      ? value.audience : DEFAULT_EXPENSE_REMINDER_SETTINGS.audience;
    const hour = EXPENSE_REMINDER_HOURS.includes(value.hour as ExpenseReminderHour)
      ? value.hour as ExpenseReminderHour : DEFAULT_EXPENSE_REMINDER_SETTINGS.hour;
    return typeof value.promptedAt === 'string' && value.promptedAt
      ? { audience, hour, promptedAt: value.promptedAt }
      : { audience, hour };
  } catch {
    return DEFAULT_EXPENSE_REMINDER_SETTINGS;
  }
}

export function expenseReminderIdentifier(tripId: string, date: string): string {
  return `${IDENTIFIER_PREFIX}${tripId}:${date}`;
}

export function isExpenseReminderIdentifier(identifier: string): boolean {
  return identifier.startsWith(IDENTIFIER_PREFIX);
}

function parseRange(dateRange: string): { start: number; end: number } | null {
  const matches = [...dateRange.matchAll(/(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\./g)];
  if (matches.length === 0) return null;
  const toIndex = (match: RegExpMatchArray) => {
    const key = { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
    const check = fromIndex(dayIndex(key));
    return check.y === key.y && check.m === key.m && check.d === key.d ? dayIndex(key) : null;
  };
  const start = toIndex(matches[0]);
  const end = toIndex(matches[matches.length - 1]);
  if (start === null || end === null || end < start) return null;
  return { start, end };
}

/** 여행 날짜 범위 안이면 몇 일째(1부터), 밖이면 null. 마지막 날이면 last. */
export function expenseReminderDay(dateRange: string, date: Date): { dayNumber: number; last: boolean } | null {
  const range = parseRange(dateRange);
  if (!range) return null;
  const index = dayIndex(localDay(date));
  if (index < range.start || index > range.end) return null;
  return { dayNumber: index - range.start + 1, last: index === range.end };
}

function truncateName(name: string): string {
  const chars = [...name.trim()];
  return chars.length > TITLE_NAME_MAX ? `${chars.slice(0, TITLE_NAME_MAX).join('')}…` : chars.join('');
}

export function expenseReminderContent(trip: Pick<ExpenseReminderTrip, 'name' | 'dateRange'>, date: Date): { title: string; body: string } {
  const name = truncateName(trip.name);
  const day = expenseReminderDay(trip.dateRange, date);
  if (day?.last) return { title: `${name} · 마지막 날`, body: '여행 마지막 날이에요. 오늘 결제한 것 다 적었나요?' };
  return {
    title: day ? `${name} · ${day.dayNumber}일째` : name,
    body: '오늘 결제한 것 다 적었나요? 빠진 게 있으면 눌러서 바로 적어요.',
  };
}

/** 예약할 알림 목록. 비어 있으면 모두 취소한다. */
export function planExpenseReminders({ trips, settings, notificationsEnabled, now }: {
  trips: ExpenseReminderTrip[];
  settings: ExpenseReminderSettings;
  notificationsEnabled: boolean;
  now: Date;
}): ExpenseReminderPlan[] {
  if (!notificationsEnabled || settings.audience === 'off') return [];
  const today = dayIndex(localDay(now));
  const plans: ExpenseReminderPlan[] = [];
  for (const trip of trips) {
    if (trip.endedAt || trip.settledAt) continue;
    if (settings.audience === 'treasurer' && !trip.isTreasurer) continue;
    const range = parseRange(trip.dateRange);
    const days = new Set<number>();
    if (range) for (let index = range.start; index <= range.end; index += 1) days.add(index);
    const started = trip.startedAt ? new Date(trip.startedAt) : null;
    if (started && Number.isFinite(started.getTime())) {
      // 시작 버튼을 누른 뒤 종료 전까지: 시작일 ~ max(날짜 범위 끝, 오늘)
      const from = dayIndex(localDay(started));
      const to = Math.max(range?.end ?? from, today);
      for (let index = from; index <= to; index += 1) days.add(index);
    }
    const tripPlans = [...days].sort((a, b) => a - b).flatMap((index) => {
      const day = fromIndex(index);
      const fireAt = new Date(day.y, day.m - 1, day.d, settings.hour, 0, 0, 0);
      if (fireAt.getTime() <= now.getTime()) return [];
      const date = keyOf(day);
      return [{
        identifier: expenseReminderIdentifier(trip.id, date),
        groupId: trip.groupId,
        tripId: trip.id,
        date,
        fireAt,
        ...expenseReminderContent(trip, fireAt),
      }];
    }).slice(0, MAX_DAYS_PER_TRIP);
    plans.push(...tripPlans);
  }
  return plans.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime()).slice(0, MAX_TOTAL);
}

/** 시트 문구용 시각: 20 → 저녁 8시, 21 → 밤 9시, 22 → 밤 10시 */
export function expenseReminderHourLabel(hour: ExpenseReminderHour): string {
  return hour >= 21 ? `밤 ${hour - 12}시` : `저녁 ${hour - 12}시`;
}

/**
 * 권한 먼저 묻기(261217_25): 이 여행을 연 사용자에게 저녁 알림을 물어볼 만한지.
 * 기기당 한 번(promptedAt), 앱 알림 켬, 받을 여행이 끄기가 아님, 본인이 총무,
 * 날짜가 있고 아직 끝나지 않은(기간·종료·정산) 여행일 때만. OS 권한 상태는 호출하는 쪽이 따로 본다.
 */
export function shouldOfferReminderPrompt({ trip, settings, notificationsEnabled, now }: {
  trip: ExpenseReminderTrip | null | undefined;
  settings: ExpenseReminderSettings;
  notificationsEnabled: boolean;
  now: Date;
}): boolean {
  if (!trip || !notificationsEnabled || settings.promptedAt || settings.audience === 'off') return false;
  if (!trip.isTreasurer || trip.endedAt || trip.settledAt) return false;
  const range = parseRange(trip.dateRange);
  return Boolean(range && range.end >= dayIndex(localDay(now)));
}
