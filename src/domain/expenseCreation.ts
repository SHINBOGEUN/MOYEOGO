import type { Expense } from './settlement';

export function createExpense(
  expense: Omit<Expense, 'createdByUserId'>,
  createdByUserId: string | undefined,
): Expense {
  return { ...expense, createdByUserId };
}

export type ExpenseFormState = {
  title: string;
  amount: string;
  payerId: string;
  participantIds: string[];
};

/** "저장하고 계속 추가" 뒤 폼: 내역·금액만 비우고 결제자·참여자는 그대로 둔다 */
export function nextExpenseFormAfterSave(form: ExpenseFormState): ExpenseFormState {
  return { title: '', amount: '', payerId: form.payerId, participantIds: [...form.participantIds] };
}
