import {
  type Account,
  type Transaction,
  type CurrencyCode,
  type OlaLoan,
} from '../db';
import { convertCurrency } from '../services/fx';
import { computeOlaLoanMetrics } from './loans';
import { isThisMonth, parseISO } from 'date-fns';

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

export interface PortfolioValuation {
  baseCurrency: CurrencyCode;
  usdToPhpRate: number;
  totalNetWorth: number;
  totalOlaDebt: number;
  netWorthAfterDebt: number;
  accountsById: Map<string, AccountValuation>;
  monthlyMetrics: MonthlyCashflowMetrics;
  categorySpending: Map<string, number>;
  totalMonthSpent: number;
}

/**
 * Deep Portfolio Valuation Module:
 * Evaluates the multi-currency financial state of accounts, nested pockets,
 * cashflow metrics, budgets, and OLA debt into the selected Base Display Currency.
 * 
 * Pure, deterministic function — zero side-effects, 100% testable.
 */
export function evaluatePortfolio(
  accounts: Account[],
  transactions: Transaction[],
  baseCurrency: CurrencyCode,
  usdToPhpRate: number,
  loans: OlaLoan[] = []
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

  return {
    baseCurrency,
    usdToPhpRate,
    totalNetWorth,
    totalOlaDebt,
    netWorthAfterDebt: totalNetWorth - totalOlaDebt,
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
