import {isExcludedFromCashflow} from './financeMetrics';
import type {RecurringItem, Transaction} from '../types/finance';

/**
 * Returns the day-of-month numbers (1..daysInMonth) on which an active recurring item
 * should appear in the Recurring calendar for a given YYYY-MM monthKey.
 */
export function getRecurringMonthDays(
  item: Pick<RecurringItem, 'cadence' | 'nextDueDate' | 'status'>,
  monthKey: string
): number[] {
  if (item.status !== 'active') return [];
  const [yStr, mStr] = monthKey.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  if (!year || monthIdx < 0 || monthIdx > 11) return [];

  const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
  const [dueY, dueM, dueD] = item.nextDueDate.split('-').map(Number);
  if (!dueY || !dueM || !dueD) return [];

  if (item.cadence === 'daily') {
    const monthStartISO = `${monthKey}-01`;
    const monthEndISO = `${monthKey}-${String(daysInMonth).padStart(2, '0')}`;
    if (item.nextDueDate > monthEndISO) return [];
    const startDay = item.nextDueDate <= monthStartISO ? 1 : dueD;
    const days: number[] = [];
    for (let d = startDay; d <= daysInMonth; d++) {
      days.push(d);
    }
    return days;
  }

  if (item.nextDueDate.startsWith(monthKey)) {
    return dueD >= 1 && dueD <= daysInMonth ? [dueD] : [];
  }

  if (item.cadence === 'monthly' && dueD >= 1 && dueD <= daysInMonth) {
    return [dueD];
  }

  return [];
}

/**
 * Finds an existing recurring schedule that matches a logged income/expense transaction
 * by scope, type, and normalized title/merchant name.
 */
export function findMatchingRecurringItem(
  tx: Pick<Transaction, 'type' | 'merchant' | 'scope' | 'isReconciliation'> | null | undefined,
  recurringItems: RecurringItem[]
): RecurringItem | null {
  if (!tx || isExcludedFromCashflow(tx)) return null;
  const targetTitle = tx.merchant.trim().toLowerCase();
  if (!targetTitle) return null;
  const targetScope = tx.scope ?? 'mine';

  return (
    recurringItems.find((item) => {
      const itemScope = item.scope ?? 'mine';
      return (
        itemScope === targetScope &&
        item.type === tx.type &&
        item.title.trim().toLowerCase() === targetTitle
      );
    }) ?? null
  );
}
