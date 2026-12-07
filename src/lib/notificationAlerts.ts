import {useMemo} from 'react';
import {
  useFinanceAuth,
  useFinanceLedger,
  useFinanceUI,
} from '../context/FinanceContext';
import {
  getNextLoanDueDate,
  isAccountLowBalance,
  isExcludedFromCashflow,
} from './financeMetrics';
import {getCurrentMonthKey, getTodayISO, shiftIsoDate} from './format';

export function useNotificationAlertCount(): number {
  const {profile, autoDeductedNotices} = useFinanceAuth();
  const {recurringItems, loans, creditCards, accounts, categories, transactions} =
    useFinanceLedger();
  const {currency, convertToBase} = useFinanceUI();

  return useMemo(() => {
    const prefs = profile?.notificationPrefs;
    const today = getTodayISO();
    const soon = shiftIsoDate(today, 3);
    const monthKey = getCurrentMonthKey();
    let count = autoDeductedNotices.length;

    if (prefs?.billsDue !== false) {
      for (const r of recurringItems) {
        if (r.status === 'active' && r.nextDueDate <= soon) count += 1;
      }
    }

    if (prefs?.loansDue !== false) {
      for (const l of loans) {
        if (l.remainingBalance > 0 && getNextLoanDueDate(l, today) <= soon) count += 1;
      }
      const todayDay = new Date().getDate();
      for (const c of creditCards) {
        if (c.statementBalance <= 0) continue;
        const diff = c.dueDay - todayDay;
        if (diff >= 0 && diff <= 3) count += 1;
      }
    }

    if (prefs?.lowBalance !== false) {
      for (const a of accounts) {
        if (isAccountLowBalance(a)) count += 1;
      }
    }

    if (prefs?.budgetAlerts !== false) {
      const hasBudgetLimit = categories.some(
        (c) => c.categoryType !== 'income' && c.monthlyLimit > 0
      );
      if (hasBudgetLimit) {
        const spentMap = new Map<string, number>();
        for (const tx of transactions) {
          if (tx.monthKey !== monthKey || tx.type !== 'expense' || isExcludedFromCashflow(tx)) {
            continue;
          }
          spentMap.set(
            tx.categoryId,
            (spentMap.get(tx.categoryId) ?? 0) + convertToBase(tx.amount, tx.currency ?? currency)
          );
        }
        for (const c of categories) {
          if (c.categoryType === 'income' || !c.monthlyLimit || c.monthlyLimit <= 0) continue;
          if ((spentMap.get(c.id) ?? 0) >= c.monthlyLimit * 0.9) count += 1;
        }
      }
    }

    return count;
  }, [
    profile?.notificationPrefs,
    recurringItems,
    loans,
    creditCards,
    accounts,
    categories,
    transactions,
    currency,
    convertToBase,
    autoDeductedNotices.length,
  ]);
}
