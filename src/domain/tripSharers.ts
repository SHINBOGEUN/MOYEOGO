// 261224_65 M1 화면 인원 기준(표시만). 실제 정산·송금(settlement.ts)은 바꾸지 않는다.
// React Native import 금지 — scripts/trip-sharers.test.mjs가 직접 읽는다.
import type { Expense, Member } from './settlement.ts';

/** 이 여행 지출들의 참여자를 합친 서로 다른 사람 id(처음 나온 순서). 나간 사람 포함, 지출에 없는 대기자는 없음 */
export function tripSharerIds(expenses: readonly Pick<Expense, 'participantIds'>[]): string[] {
  const seen = new Set<string>();
  for (const expense of expenses) for (const id of expense.participantIds) seen.add(id);
  return [...seen];
}

/** 쓴 돈 아래 평균 줄: 지출 있으면 "N명 평균 …", 0건이면 지금처럼 "한 사람 평균 0원" */
export function tripAverageLine(expenses: readonly Pick<Expense, 'amount' | 'participantIds'>[], money: (value: number) => string): string {
  const count = tripSharerIds(expenses).length;
  if (count === 0) return `한 사람 평균 ${money(0)}`;
  const total = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  return `${count}명 평균 ${money(Math.round(total / count))}`;
}

/** 지출 줄 둘째 줄 기준 인원: 참여 중 멤버 + 그 지출에 들어간 사람(모임 순서). 지출에 없는 대기·나간 사람 때문에 "모두 함께"가 깨지지 않게 */
export function splitBaseMembers<M extends Pick<Member, 'id'>>(members: readonly M[], activeIds: ReadonlySet<string>, participantIds: readonly string[]): M[] {
  return members.filter((member) => activeIds.has(member.id) || participantIds.includes(member.id));
}

/** 정산 표에 보일 사람: 참여 중 멤버 + 지출에 한 번이라도 나온 사람(낸 사람·참여자). 지출에 없는 대기·나간 사람의 0원 줄은 뺀다 */
export function settlementTableMemberIds(members: readonly Pick<Member, 'id'>[], activeIds: ReadonlySet<string>, expenses: readonly Pick<Expense, 'payerId' | 'participantIds'>[]): Set<string> {
  const appeared = new Set<string>();
  for (const expense of expenses) {
    appeared.add(expense.payerId);
    for (const id of expense.participantIds) appeared.add(id);
  }
  return new Set(members.filter((member) => activeIds.has(member.id) || appeared.has(member.id)).map((member) => member.id));
}

/**
 * 화면 인원 기준이 될 "참여 중" 멤버 id(261224_65 재점검 A1).
 * 로그인 안 함 = 모두 참여 중. 로그인했는데 이 모임 멤버 상태를 모르면(불러오는 중·첫 불러오기 실패·서버에 없는 모임) 모두 참여 중으로 본다 →
 * 빈 집합 때문에 일부만 나눈 지출이 "모두 함께"로 보이거나 정산 표 줄이 빠지지 않게. 상태를 알면 'active'만.
 */
export function displayActiveMemberIds(
  members: readonly Pick<Member, 'id'>[],
  statuses: Readonly<Record<string, string>> | undefined,
  hasAuthenticatedAccount: boolean,
): Set<string> {
  if (!hasAuthenticatedAccount || !statuses) return new Set(members.map((member) => member.id));
  return new Set(members.filter((member) => statuses[member.id] === 'active').map((member) => member.id));
}
