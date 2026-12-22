// 공유 지출 초안 행 동작·문구 (작업지시 261222_51, qa F1).
// 지우기는 이 폰의 초안만 지운다(서버 지출은 절대 지우지 않음). 정산 계산·서버 규칙은 바꾸지 않는다.
import type { Expense, Member } from './settlement';

type DraftLike = {
  expense: Pick<Expense, 'id' | 'title' | 'amount' | 'payerId' | 'participantIds'>;
  legacy?: true;
  submission?: { safeToResend: boolean };
};
type MemberStatus = 'active' | 'pending' | 'removed';

export type ExpenseDraftRowAction = { key: 'review' | 'resend' | 'delete'; label: string; disabled: boolean };

/** 초안 한 줄의 버튼. 지우기는 모든 상태에 있고, 보내는 중(busy)이면 비활성 */
export function expenseDraftRowActions(draft: DraftLike, state: { busy: boolean; settled: boolean }): ExpenseDraftRowAction[] {
  const actions: ExpenseDraftRowAction[] = [];
  if (draft.submission) {
    if (draft.submission.safeToResend) actions.push({ key: 'resend', label: '다시 제출', disabled: state.busy });
  } else {
    actions.push({ key: 'review', label: '초안 검토', disabled: state.busy || state.settled });
  }
  actions.push({ key: 'delete', label: '지우기', disabled: state.busy });
  return actions;
}

/** 지우기 확인창. 서버 반영을 확인 못 한 초안(제출함·이전 기기 기록)은 목록에 남을 수 있다고 덧붙임 */
export function expenseDraftDeleteConfirm(draft: DraftLike, amountText: string): { title: string; body: string } {
  const lines = [`${draft.expense.title} · ${amountText}`, '이 폰에 있는 초안만 지워져요.'];
  if (draft.submission || draft.legacy) lines.push('이미 저장된 지출이면 목록에는 그대로 남아요.');
  return { title: '초안을 지울까요?', body: lines.join('\n') };
}

/** 초안의 결제자·나눌 사람 중 지금 모임에 없는 사람(나감·수락 전). 상태를 모르면(로컬 모임) 빈 목록 */
export function draftInactiveMembers(
  expense: Pick<Expense, 'payerId' | 'participantIds'>,
  members: readonly Member[],
  statuses: Readonly<Record<string, MemberStatus>> | undefined,
): Member[] {
  if (!statuses) return [];
  const ids = new Set([expense.payerId, ...expense.participantIds]);
  return members.filter(({ id }) => ids.has(id) && statuses[id] !== 'active');
}

/** 모임에 없는 사람 때문에 저장이 거절될 때 쉬운 말 안내 */
export function draftInactiveMembersMessage(names: readonly string[]): string {
  const who = names.length ? names.join(', ') : '모임에 없는 사람';
  return `${who}님은 지금 모임에 없어요. 초안 검토에서 빼고 다시 저장해 주세요.`;
}

export type SettlementDraftBlockTarget = { expenseId: string; action: 'review' | 'resend'; title: string };

/** 정산을 막는 초안 중 먼저 처리할 하나(목록 순서). 저장 전 → 초안 검토, 다시 보낼 수 있음 → 다시 제출 */
export function settlementDraftBlockTarget(drafts: readonly DraftLike[] | null | undefined): SettlementDraftBlockTarget | null {
  const draft = (drafts ?? []).find(({ submission }) => !submission || submission.safeToResend);
  if (!draft) return null;
  return { expenseId: draft.expense.id, action: draft.submission ? 'resend' : 'review', title: draft.expense.title };
}

/** 정산 막힘 안내(초안). 초안은 여행 화면 "공유 지출 초안"에 있다고 알려 주고 바로 가는 버튼 이름을 준다 */
export function settlementDraftBlockMessage(target: SettlementDraftBlockTarget): { title: string; body: string; actionLabel: string } {
  return target.action === 'resend'
    ? { title: '아직 저장되지 않은 지출이 있어요', body: `"${target.title}" 지출을 다시 제출한 뒤 정산해 주세요. 여행 화면의 공유 지출 초안에 있어요.`, actionLabel: '다시 제출' }
    : { title: '아직 저장되지 않은 지출이 있어요', body: `"${target.title}" 초안을 저장한 뒤 정산해 주세요. 여행 화면의 공유 지출 초안에 있어요.`, actionLabel: '초안 검토' };
}

/** 정산 완료 확인창 본문. 공유 모임이면 남의 폰 초안은 빠진다는 한 줄 추가 */
export function settlementCompleteConfirmBody(shared: boolean): string {
  const base = '모든 송금이 끝난 뒤 완료로 표시해 주세요. 완료하면 지출 추가가 잠깁니다.';
  return shared ? `${base}\n친구가 자기 폰에 저장만 하고 제출하지 않은 지출은 빠져요.` : base;
}
