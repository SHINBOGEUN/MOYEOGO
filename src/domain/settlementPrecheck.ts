// 정산 요청·완료 직전 서버 재조회 비교 (작업지시 261222_48).
// 화면에 있는 지출(이 기기)과 서버에서 다시 불러온 지출을 비교한다. 정산 계산식은 settlement.ts 그대로 쓴다.
import { calculateBalances } from './settlement.ts';
import type { Expense, Member } from './settlement';

export type SettlementPrecheckDifference = 'balances' | 'expenses' | 'amounts' | 'participants';

export type SettlementPrecheckResult =
  | { status: 'same' }
  | { status: 'changed'; differences: SettlementPrecheckDifference[] }
  | { status: 'load-failed' };

type ExpenseInput = Pick<Expense, 'id' | 'amount' | 'payerId' | 'participantIds'>;

function sameIdSet(left: readonly string[], right: readonly string[]): boolean {
  const a = new Set(left);
  const b = new Set(right);
  return a.size === b.size && [...a].every((id) => b.has(id));
}

function balancesOf(members: readonly Member[], expenses: readonly ExpenseInput[]): Record<string, number> | null {
  try {
    return calculateBalances([...members], expenses.map((expense) => ({ ...expense, title: '' })));
  } catch {
    return null;
  }
}

/**
 * remoteExpenses가 undefined면 서버에서 불러오지 못한 것 → 'load-failed'(처리하지 않음).
 * 지출 목록(id)·금액·결제자·참여자·멤버별 금액 중 하나라도 다르면 'changed'. 순서는 보지 않는다.
 */
export function compareSettlementInputs(
  members: readonly Member[],
  localExpenses: readonly ExpenseInput[],
  remoteExpenses: readonly ExpenseInput[] | undefined,
): SettlementPrecheckResult {
  if (!remoteExpenses) return { status: 'load-failed' };
  const differences = new Set<SettlementPrecheckDifference>();
  const remoteById = new Map(remoteExpenses.map((expense) => [expense.id, expense]));
  if (!sameIdSet(localExpenses.map(({ id }) => id), remoteExpenses.map(({ id }) => id))
    || localExpenses.length !== remoteExpenses.length) {
    differences.add('expenses');
  }
  for (const local of localExpenses) {
    const remote = remoteById.get(local.id);
    if (!remote) continue;
    if (local.amount !== remote.amount || local.payerId !== remote.payerId) differences.add('amounts');
    if (!sameIdSet(local.participantIds, remote.participantIds)) differences.add('participants');
  }
  const localBalances = balancesOf(members, localExpenses);
  const remoteBalances = balancesOf(members, remoteExpenses);
  if (Boolean(localBalances) !== Boolean(remoteBalances)
    || (localBalances && remoteBalances && members.some(({ id }) => localBalances[id] !== remoteBalances[id]))) {
    differences.add('balances');
  }
  return differences.size ? { status: 'changed', differences: [...differences] } : { status: 'same' };
}
