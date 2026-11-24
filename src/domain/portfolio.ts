import {
  type Account,
  type CreditCard,
  type CurrencyCode,
  type ForexPosition,
  type OlaLoan,
  type RecurringBill,
  type Transaction,
} from '../db';
import { convertCurrency } from '../services/fx';
import { computeOlaLoanMetrics } from './loans';
import {
  addMonths,
  differenceInCalendarDays,
  endOfDay,
  endOfMonth,
  isThisMonth,
  parseISO,
  setDate,
  startOfDay,
} from 'date-fns';

export interface PocketValuation {
  pocket: Account;
  displayedBalance: number;
  displayedTarget: number;
  progressPercentage: number;
}

export interface AccountValuation {
  account: Account;
  nativeSpendable: number;
  nativePocketsSum: number;
  nativeTotal: number;
  displayedSpendable: number;
  displayedPocketsSum: number;
  displayedTotal: number;
  pockets: PocketValuation[];
}

export interface MonthlyCashflowMetrics {
  income: number;
  expense: number;
  netSavings: number;
}

export interface KinsenasObligationItem {
  id: string;
  kind: 'ola' | 'bill';
  title: string;
  amountInBase: number;
  dueDateIso: string;
  accountId: string;
  isOverdue: boolean;
}

export interface KinsenasCycleSummary {
  cycleLabel: string;
  nextCycleLabel: string;
  currentCutoffDateIso: string;
  nextCutoffDateIso: string;
  daysRemainingInCycle: number;
  liquidCashInBase: number;
  dueThisCycleTotal: number;
  dueNextCycleTotal: number;
  safeToSpendUntilPayday: number;
  safePerDay: number;
  thisCycleItems: KinsenasObligationItem[];
  nextCycleItems: KinsenasObligationItem[];
}

export interface PortfolioValuation {
  baseCurrency: CurrencyCode;
  usdToPhpRate: number;
  totalNetWorth: number;
  totalForexValue: number;
  totalAssets: number;
  totalOlaDebt: number;
  totalCreditCardDebt: number;
  totalDebt: number;
  netWorthAfterDebt: number;
  accountsById: Map<string, AccountValuation>;
  monthlyMetrics: MonthlyCashflowMetrics;
  categorySpending: Map<string, number>;
  totalMonthSpent: number;
}

/**
 * Deep Portfolio Valuation Module:
 * Evaluates the multi-currency financial state of accounts, nested pockets,
 * forex positions, cashflow metrics, budgets, credit card debt, and OLA debt
 * into the selected Base Display Currency.
 *
 * Pure, deterministic function — zero side-effects, 100% testable.
 */
export function evaluatePortfolio(
  accounts: Account[],
  transactions: Transaction[],
  baseCurrency: CurrencyCode,
  usdToPhpRate: number,
  loans: OlaLoan[] = [],
  creditCards: CreditCard[] = [],
  forexPositions: ForexPosition[] = []
): PortfolioValuation {
  const topAccounts = accounts.filter((a) => !a.isPocket);
  const pockets = accounts.filter((a) => a.isPocket);

  // Group pockets by parent account
  const pocketsByParent = new Map<string, Account[]>();
  pockets.forEach((p) => {
    if (p.parentAccountId) {
      const list = pocketsByParent.get(p.parentAccountId) || [];
      list.push(p);
      pocketsByParent.set(p.parentAccountId, list);
    }
  });

  const accountsById = new Map<string, AccountValuation>();
  let totalNetWorth = 0;

  // Compute valuations for each top-level account and its nested pockets
  topAccounts.forEach((acc) => {
    const nestedPockets = pocketsByParent.get(acc.id) || [];

    // Native sum of nested pockets in account's native currency
    const nativePocketsSum = nestedPockets.reduce(
      (sum, p) =>
        sum + convertCurrency(p.balance, p.currency, acc.currency, usdToPhpRate),
      0
    );

    const nativeSpendable = acc.balance;
    const nativeTotal = nativeSpendable + nativePocketsSum;

    // Convert to target Base Display Currency
    const displayedSpendable = convertCurrency(
      nativeSpendable,
      acc.currency,
      baseCurrency,
      usdToPhpRate
    );
    const displayedPocketsSum = convertCurrency(
      nativePocketsSum,
      acc.currency,
      baseCurrency,
      usdToPhpRate
    );
    const displayedTotal = displayedSpendable + displayedPocketsSum;

    // Accumulate total Net Worth
    totalNetWorth += displayedTotal;

    // Valuate nested pockets
    const evaluatedPockets: PocketValuation[] = nestedPockets.map((p) => {
      const dispBal = convertCurrency(
        p.balance,
        p.currency,
        baseCurrency,
        usdToPhpRate
      );
      const dispTarget = convertCurrency(
        p.targetAmount || p.balance || 10000,
        p.currency,
        baseCurrency,
        usdToPhpRate
      );
      const pct = Math.min(
        100,
        Math.round(((p.balance || 0) / (p.targetAmount || 1)) * 100)
      );
      return {
        pocket: p,
        displayedBalance: dispBal,
        displayedTarget: dispTarget,
        progressPercentage: pct,
      };
    });

    accountsById.set(acc.id, {
      account: acc,
      nativeSpendable,
      nativePocketsSum,
      nativeTotal,
      displayedSpendable,
      displayedPocketsSum,
      displayedTotal,
      pockets: evaluatedPockets,
    });
  });

  // Calculate current month's cashflow and category spending
  let monthlyIncome = 0;
  let monthlyExpense = 0;
  const categorySpending = new Map<string, number>();

  transactions.forEach((tx) => {
    try {
      const txDate = parseISO(tx.date);
      if (isThisMonth(txDate)) {
        const amtDisp = convertCurrency(
          tx.amount,
          tx.currency,
          baseCurrency,
          usdToPhpRate
        );

        if (tx.type === 'income') {
          monthlyIncome += amtDisp;
        } else if (tx.type === 'expense') {
          monthlyExpense += amtDisp;
          categorySpending.set(
            tx.category,
            (categorySpending.get(tx.category) || 0) + amtDisp
          );
        }
      }
    } catch {
      // Ignore unparseable date strings
    }
  });

  const totalMonthSpent = monthlyExpense;

  const totalOlaDebt = loans
    .filter((l) => l.status !== 'paid')
    .reduce((sum, loan) => {
      const { remainingBalance } = computeOlaLoanMetrics(loan);
      return sum + convertCurrency(remainingBalance, 'PHP', baseCurrency, usdToPhpRate);
    }, 0);

  const totalCreditCardDebt = creditCards.reduce((sum, card) => {
    const owed = Math.max(0, card.statementBalance);
    return sum + convertCurrency(owed, card.currency, baseCurrency, usdToPhpRate);
  }, 0);

  const totalForexValue = forexPositions.reduce((sum, pos) => {
    return sum + convertCurrency(pos.amount, pos.currency, baseCurrency, usdToPhpRate);
  }, 0);

  const totalAssets = totalNetWorth + totalForexValue;
  const totalDebt = totalOlaDebt + totalCreditCardDebt;

  return {
    baseCurrency,
    usdToPhpRate,
    totalNetWorth,
    totalForexValue,
    totalAssets,
    totalOlaDebt,
    totalCreditCardDebt,
    totalDebt,
    netWorthAfterDebt: totalAssets - totalDebt,
    accountsById,
    monthlyMetrics: {
      income: monthlyIncome,
      expense: monthlyExpense,
      netSavings: monthlyIncome - monthlyExpense,
    },
    categorySpending,
    totalMonthSpent,
  };
}

/**
 * Evaluates cashflow around Philippine Kinsenas (15th / Month-End) pay cycles,
 * partitioning active OLA installments and recurring bills into current vs next cutoff.
 */
export function evaluateKinsenasPlanner(
  accounts: Account[],
  recurringBills: RecurringBill[],
  loans: OlaLoan[],
  baseCurrency: CurrencyCode,
  usdToPhpRate: number,
  now: Date = new Date()
): KinsenasCycleSummary {
  const today = startOfDay(now);
  const isFirstHalf = now.getDate() <= 15;

  const currentCutoff = isFirstHalf
    ? endOfDay(setDate(today, 15))
    : endOfDay(endOfMonth(today));
  const nextCutoff = isFirstHalf
    ? endOfDay(endOfMonth(today))
    : endOfDay(setDate(addMonths(today, 1), 15));

  const cycleLabel = isFirstHalf
    ? '1st Kinsenas (Until 15th)'
    : '2nd Kinsenas (Until Month-End)';
  const nextCycleLabel = isFirstHalf
    ? '2nd Kinsenas (Until Month-End)'
    : 'Next 1st Kinsenas (Until 15th)';

  const daysRemainingInCycle = Math.max(
    1,
    differenceInCalendarDays(startOfDay(currentCutoff), today) + 1
  );

  // Sum spendable cash across top-level banks, e-wallets, and physical cash
  const liquidCashInBase = accounts
    .filter(
      (a) =>
        !a.isPocket &&
        (a.type === 'bank' || a.type === 'wallet' || a.type === 'cash')
    )
    .reduce(
      (sum, acc) =>
        sum + convertCurrency(acc.balance, acc.currency, baseCurrency, usdToPhpRate),
      0
    );

  const accountById = new Map(accounts.map((a) => [a.id, a]));

  const rawItems: KinsenasObligationItem[] = [
    ...loans
      .filter((l) => l.status !== 'paid')
      .map((loan) => ({
        id: loan.id,
        kind: 'ola' as const,
        title: loan.loanLabel
          ? `${loan.appName} (${loan.loanLabel})`
          : loan.appName,
        amountInBase: convertCurrency(
          loan.installmentAmount,
          'PHP',
          baseCurrency,
          usdToPhpRate
        ),
        dueDateIso: loan.nextDueDate,
        accountId: loan.paymentAccountId,
        isOverdue: false,
      })),
    ...recurringBills.map((bill) => {
      const acc = accountById.get(bill.accountId);
      return {
        id: bill.id,
        kind: 'bill' as const,
        title: bill.name,
        amountInBase: convertCurrency(
          bill.amount,
          acc?.currency || 'PHP',
          baseCurrency,
          usdToPhpRate
        ),
        dueDateIso: bill.nextDueDate,
        accountId: bill.accountId,
        isOverdue: false,
      };
    }),
  ];

  const thisCycleItems: KinsenasObligationItem[] = [];
  const nextCycleItems: KinsenasObligationItem[] = [];
  let dueThisCycleTotal = 0;
  let dueNextCycleTotal = 0;

  for (const item of rawItems) {
    try {
      const dueDate = parseISO(item.dueDateIso);
      if (Number.isNaN(dueDate.getTime())) continue;

      if (dueDate <= currentCutoff) {
        const overdue = startOfDay(dueDate) < today;
        thisCycleItems.push({ ...item, isOverdue: overdue });
        dueThisCycleTotal += item.amountInBase;
      } else if (dueDate <= nextCutoff) {
        nextCycleItems.push(item);
        dueNextCycleTotal += item.amountInBase;
      }
    } catch {
      // Skip malformed date strings
    }
  }

  const byDueDateAsc = (a: KinsenasObligationItem, b: KinsenasObligationItem) =>
    a.dueDateIso.localeCompare(b.dueDateIso);
  thisCycleItems.sort(byDueDateAsc);
  nextCycleItems.sort(byDueDateAsc);

  const safeToSpendUntilPayday = liquidCashInBase - dueThisCycleTotal;
  const safePerDay = Math.max(0, safeToSpendUntilPayday / daysRemainingInCycle);

  return {
    cycleLabel,
    nextCycleLabel,
    currentCutoffDateIso: currentCutoff.toISOString(),
    nextCutoffDateIso: nextCutoff.toISOString(),
    daysRemainingInCycle,
    liquidCashInBase,
    dueThisCycleTotal,
    dueNextCycleTotal,
    safeToSpendUntilPayday,
    safePerDay,
    thisCycleItems,
    nextCycleItems,
  };
}

/**
 * Valuates a single amount from its native currency to the Base Display Currency.
 */
export function valuateAmount(
  amount: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  usdToPhpRate: number
): number {
  return convertCurrency(amount, fromCurrency, toCurrency, usdToPhpRate);
}
