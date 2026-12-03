import type { Trip } from './models';
import type { Expense, Member } from './settlement';

export function getExpenseMemberChoices(
  members: Member[],
  memberStatuses?: Readonly<Record<string, 'active' | 'pending' | 'removed'>>,
  existingExpense?: Pick<Expense, 'payerId' | 'participantIds'>,
) {
  const isActive = ({ id }: Member) => !memberStatuses || memberStatuses[id] === 'active';
  return {
    payers: members.filter((member) => isActive(member) || existingExpense?.payerId === member.id),
    participants: members.filter((member) => isActive(member) || existingExpense?.participantIds.includes(member.id)),
  };
}

export function replaceTripExpense(trip: Trip, updatedExpense: Expense): Trip {
  return {
    ...trip,
    expenses: trip.expenses.map((expense) =>
      expense.id === updatedExpense.id
        ? { ...updatedExpense, createdByUserId: expense.createdByUserId }
        : expense,
    ),
  };
}

export function removeTripExpense(trip: Trip, expenseId: string): Trip {
  return {
    ...trip,
    expenses: trip.expenses.filter((expense) => expense.id !== expenseId),
  };
}
