import {advanceDateByCadence, formatLongDate, getTodayISO} from './format';
import {computeNextPaydayDate, isExcludedFromCashflow} from './financeMetrics';
import type {
  PaydaySchedule,
  RecurringCadence,
  RecurringEndCondition,
  RecurringItem,
  Transaction,
} from '../types/finance';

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

/**
 * Returns true strictly when a recurring item has opted into Auto-log on due date.
 * Default is always false unless explicitly enabled by the user.
 */
export function isAutoLogEnabled(
  item: Pick<RecurringItem, 'autoLog' | 'paymentHandling'>
): boolean {
  if (typeof item.autoLog === 'boolean') return item.autoLog;
  return item.paymentHandling === 'auto';
}

/**
 * Deterministic idempotency key for a single recurring schedule cycle (item + due date).
 */
export function getRecurringCycleKey(itemId: string, dueDate: string): string {
  return `${itemId}::${dueDate}`;
}

/**
 * Pure, idempotent catch-up selector: returns active opt-in recurring items whose
 * due date is today or newly passed and have NOT been logged yet for that cycle.
 */
export function selectDueAutoLogItems(opts: {
  items: RecurringItem[];
  ownerId: string;
  todayISO?: string;
  processedCycleKeys?: ReadonlySet<string>;
}): RecurringItem[] {
  const {items, ownerId, todayISO = getTodayISO(), processedCycleKeys} = opts;
  const due: RecurringItem[] = [];
  const seenKeys = new Set<string>();

  for (const item of items) {
    if (item.status !== 'active') continue;
    if (!isAutoLogEnabled(item)) continue;
    if (item.ownerId !== ownerId) continue;
    if (item.startDate && item.startDate > todayISO) continue;
    if (item.nextDueDate > todayISO) continue;
    if (isRecurringCompleted(item)) continue;
    if (item.lastAutoLoggedDueDate === item.nextDueDate) continue;
    const cycleKey = getRecurringCycleKey(item.id, item.nextDueDate);
    if (processedCycleKeys?.has(cycleKey) || seenKeys.has(cycleKey)) continue;
    seenKeys.add(cycleKey);
    due.push(item);
  }

  return due;
}

/**
 * Builds a single calm summary toast copy for 1+ auto-logged recurring items.
 */
export function buildAutoLogSummaryMessage(
  logged: {title: string; formattedAmount: string}[]
): string {
  if (logged.length === 0) return '';
  if (logged.length === 1) {
    return `Auto-logged ${logged[0].title} (${logged[0].formattedAmount})`;
  }
  const preview = logged
    .slice(0, 2)
    .map((item) => item.title)
    .join(', ');
  const extra = logged.length > 2 ? ` +${logged.length - 2} more` : '';
  return `Auto-logged ${logged.length} recurring items (${preview}${extra})`;
}

/**
 * Advances a YYYY-MM-DD date by one cadence interval with month-end clamping
 * (e.g. 2026-01-31 + monthly -> 2026-02-28; 2028-02-29 + yearly -> 2029-02-28).
 */
export function advanceDateByCadenceClamped(
  isoDate: string,
  cadence: RecurringCadence
): string {
  const parts = isoDate.split('-').map(Number);
  const y = parts[0];
  const m = parts[1];
  const d = parts[2];
  if (!y || !m || !d) return isoDate;

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const clampToMonth = (targetYear: number, targetMonthZeroIdx: number, desiredDay: number) => {
    const normalized = new Date(targetYear, targetMonthZeroIdx, 1);
    const ny = normalized.getFullYear();
    const nmIdx = normalized.getMonth();
    const daysInTargetMonth = new Date(ny, nmIdx + 1, 0).getDate();
    const clampedDay = Math.min(desiredDay, daysInTargetMonth);
    return `${ny}-${pad2(nmIdx + 1)}-${pad2(clampedDay)}`;
  };

  switch (cadence) {
    case 'daily': {
      const dt = new Date(y, m - 1, d + 1);
      return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    }
    case 'weekly': {
      const dt = new Date(y, m - 1, d + 7);
      return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    }
    case 'biweekly': {
      const dt = new Date(y, m - 1, d + 14);
      return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    }
    case 'twice_monthly': {
      const dt = new Date(y, m - 1, d + 15);
      return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
    }
    case 'monthly':
      return clampToMonth(y, m - 1 + 1, d);
    case 'quarterly':
      return clampToMonth(y, m - 1 + 3, d);
    case 'semiannual':
      return clampToMonth(y, m - 1 + 6, d);
    case 'yearly':
      return clampToMonth(y + 1, m - 1, d);
  }
}

/**
 * Builds a plain-English recurring schedule preview sentence for the composer.
 * Example: "Logged for Dec 20, 2026. Next entry appears on Jan 20, 2027."
 */
export function buildRecurringSchedulePreview(opts: {
  startDate: string;
  cadence: RecurringCadence;
  endCondition?: RecurringEndCondition;
  endDate?: string;
  maxPayments?: number;
}): {nextDateISO: string; summary: string} {
  const nextDateISO = advanceDateByCadenceClamped(opts.startDate, opts.cadence);
  const startLabel = formatLongDate(opts.startDate, 'words');
  const nextLabel = formatLongDate(nextDateISO, 'words');
  let suffix = '';
  if (opts.endCondition === 'until_date' && opts.endDate) {
    suffix = ` Stops after ${formatLongDate(opts.endDate, 'words')}.`;
  } else if (opts.endCondition === 'payments' && opts.maxPayments && opts.maxPayments > 0) {
    suffix = ` Repeats for ${opts.maxPayments} ${opts.maxPayments === 1 ? 'payment' : 'payments'}.`;
  }
  return {
    nextDateISO,
    summary: `Logged for ${startLabel}. Next entry appears on ${nextLabel}.${suffix}`,
  };
}
