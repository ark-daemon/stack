import {advanceDateByCadence, getTodayISO} from './format';
import {computeNextPaydayDate, isExcludedFromCashflow} from './financeMetrics';
import type {PaydaySchedule, RecurringItem, Transaction} from '../types/finance';

/**
 * Checks whether a recurring schedule has satisfied its configured end condition.
 */
export function isRecurringCompleted(
  item: Pick<
    RecurringItem,
    | 'endCondition'
    | 'endDate'
    | 'maxPayments'
    | 'maxTotalAmount'
    | 'completedPayments'
    | 'completedTotalAmount'
    | 'nextDueDate'
  >
): boolean {
  const cond = item.endCondition ?? 'forever';
  if (cond === 'forever') return false;
  if (cond === 'until_date' && item.endDate) {
    return item.nextDueDate > item.endDate;
  }
  if (cond === 'payments' && item.maxPayments && item.maxPayments > 0) {
    return (item.completedPayments ?? 0) >= item.maxPayments;
  }
  if (cond === 'total' && item.maxTotalAmount && item.maxTotalAmount > 0) {
    return (item.completedTotalAmount ?? 0) >= item.maxTotalAmount;
  }
  return false;
}

/**
 * Computes the next recurring state after one payment/deduction is logged.
 */
export function computeNextRecurringState(
  item: Pick<
    RecurringItem,
    | 'cadence'
    | 'nextDueDate'
    | 'amount'
    | 'endCondition'
    | 'endDate'
    | 'maxPayments'
    | 'maxTotalAmount'
    | 'completedPayments'
    | 'completedTotalAmount'
    | 'status'
  >
): {
  nextDueDate: string;
  completedPayments: number;
  completedTotalAmount: number;
  status: 'active' | 'paused';
  reachedEnd: boolean;
} {
  const nextDueDate = advanceDateByCadence(item.nextDueDate, item.cadence);
  const completedPayments = (item.completedPayments ?? 0) + 1;
  const completedTotalAmount = Math.round(((item.completedTotalAmount ?? 0) + item.amount) * 100) / 100;
  const reachedEnd = isRecurringCompleted({
    ...item,
    nextDueDate,
    completedPayments,
    completedTotalAmount,
  });
  return {
    nextDueDate,
    completedPayments,
    completedTotalAmount,
    status: reachedEnd ? 'paused' : item.status,
    reachedEnd,
  };
}

/**
 * Steps a YYYY-MM-DD date backward by one recurring cadence interval (used for Undo after reload).
 */
export function rewindDateByCadence(iso: string, cadence: RecurringItem['cadence']): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(y, m - 1, d);
  if (cadence === 'daily') dt.setDate(dt.getDate() - 1);
  else if (cadence === 'weekly') dt.setDate(dt.getDate() - 7);
  else if (cadence === 'biweekly') dt.setDate(dt.getDate() - 14);
  else if (cadence === 'twice_monthly') dt.setDate(dt.getDate() - 15);
  else if (cadence === 'quarterly') dt.setMonth(dt.getMonth() - 3);
  else if (cadence === 'yearly') dt.setFullYear(dt.getFullYear() - 1);
  else dt.setMonth(dt.getMonth() - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/**
 * Returns true when an active recurring bill/income has already been marked paid for the current cycle.
 */
export function isRecurringPaidForCycle(
  item: Pick<RecurringItem, 'status' | 'cadence' | 'lastPaidDate' | 'nextDueDate'>,
  todayISO: string
): boolean {
  if (item.status !== 'active' || !item.lastPaidDate) return false;
  if (item.nextDueDate <= todayISO) return false;
  if (item.cadence === 'daily') return item.lastPaidDate === todayISO;
  if (item.cadence === 'weekly' || item.cadence === 'biweekly') {
    return item.lastPaidDate === todayISO;
  }
  return item.lastPaidDate.slice(0, 7) === todayISO.slice(0, 7);
}

/**
 * Shared selector for active, unpaid recurring bills/income due on or before the next payday cutoff.
 * Used identically across DesktopSidebar badge, MobileMore badge, and RecurringView so counts never drift.
 */
export function countDueRecurringItems(
  items: Pick<RecurringItem, 'status' | 'cadence' | 'lastPaidDate' | 'nextDueDate'>[],
  paydaySchedule?: PaydaySchedule,
  todayISO: string = getTodayISO()
): number {
  const {nextPaydayISO} = computeNextPaydayDate(todayISO, paydaySchedule);
  let total = 0;
  for (const item of items) {
    if (item.status !== 'active') continue;
    if (isRecurringPaidForCycle(item, todayISO)) continue;
    if (item.nextDueDate <= nextPaydayISO) total += 1;
  }
  return total;
}

/**
 * Returns the day-of-month numbers (1..daysInMonth) on which an active recurring item
 * should appear in the Recurring calendar for a given YYYY-MM monthKey.
 */
export function getRecurringMonthDays(
  item: Pick<RecurringItem, 'cadence' | 'nextDueDate' | 'status' | 'lastPaidDate'>,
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

  const dueMonthKey = item.nextDueDate.slice(0, 7);
  const clampedDueD = Math.min(dueD, daysInMonth);

  // Do not project future-scheduled bills backward into months before their nextDueDate,
  // unless they were already marked paid during this exact calendar month.
  if (monthKey < dueMonthKey) {
    if (item.lastPaidDate?.startsWith(monthKey)) {
      const paidDay = Number(item.lastPaidDate.slice(8, 10));
      const d = dueD >= 1 && dueD <= daysInMonth ? dueD : Math.min(paidDay || 1, daysInMonth);
      return [d];
    }
    return [];
  }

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

  if (item.cadence === 'weekly' || item.cadence === 'biweekly') {
    const stepDays = item.cadence === 'weekly' ? 7 : 14;
    const cur = new Date(dueY, dueM - 1, dueD);
    const monthStart = new Date(year, monthIdx, 1);
    const monthEnd = new Date(year, monthIdx, daysInMonth);
    const days: number[] = [];
    let guard = 0;
    while (cur <= monthEnd && guard < 400) {
      if (cur >= monthStart) {
        days.push(cur.getDate());
      }
      cur.setDate(cur.getDate() + stepDays);
      guard += 1;
    }
    return days;
  }

  if (item.nextDueDate.startsWith(monthKey)) {
    if (item.cadence === 'twice_monthly') {
      const other = dueD <= 15 ? Math.min(daysInMonth, dueD + 15) : Math.max(1, dueD - 15);
      return Array.from(new Set([clampedDueD, other]))
        .filter((d) => d >= 1 && d <= daysInMonth)
        .sort((a, b) => a - b);
    }
    return clampedDueD >= 1 && clampedDueD <= daysInMonth ? [clampedDueD] : [];
  }

  if (item.cadence === 'twice_monthly') {
    const other = clampedDueD <= 15 ? Math.min(daysInMonth, clampedDueD + 15) : Math.max(1, clampedDueD - 15);
    return Array.from(new Set([clampedDueD, other]))
      .filter((d) => d >= 1 && d <= daysInMonth)
      .sort((a, b) => a - b);
  }

  if (item.cadence === 'monthly') {
    return [clampedDueD];
  }

  if (item.cadence === 'quarterly') {
    const monthDiff = (year - dueY) * 12 + (monthIdx + 1 - dueM);
    if (monthDiff >= 0 && monthDiff % 3 === 0) {
      return [clampedDueD];
    }
  }

  if (item.cadence === 'yearly' && monthIdx + 1 === dueM) {
    return [clampedDueD];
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
