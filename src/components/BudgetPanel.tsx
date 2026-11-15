import React, { useState, useMemo } from 'react';
import {
  PieChart,
  Plus,
  Pencil,
  Check,
  X,
  Calendar,
  CheckCircle2,
  Trash2,
  AlertTriangle,
  ArrowRight,
  TrendingDown,
} from 'lucide-react';
import { isThisMonth, parseISO, format, differenceInDays } from 'date-fns';
import {
  db,
  type Budget,
  type RecurringBill,
  type Transaction,
  type Account,
  type CurrencyCode,
  type OlaLoan,
} from '../db';
import { recordTransaction } from '../domain/ledger';
import {
  advanceRecurringDueDate,
  getCadenceLabel,
} from '../domain/entryConfig';
import { convertCurrency } from '../services/fx';
import { EXPENSE_CATEGORIES } from '../services/parser';
import { OlaLoansCard } from './OlaLoansCard';
import { KinsenasPlannerCard } from './KinsenasPlannerCard';
import { cn, formatCurrency } from '../lib/utils';
import { triggerHaptic } from '../lib/haptics';

interface BudgetPanelProps {
  budgets: Budget[];
  recurringBills: RecurringBill[];
  transactions: Transaction[];
  accounts: Account[];
  loans?: OlaLoan[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  categorySpending?: Map<string, number>;
  totalMonthSpent?: number;
}

const CATEGORY_COLORS: Record<string, string> = {
  'Food & Dining': '#F59E0B',
  Transportation: '#38BDF8',
  Utilities: '#EC4899',
  Subscriptions: '#8B5CF6',
  'Loan & OLA': '#F43F5E',
  Shopping: '#10B981',
  Health: '#EF4444',
  Investments: '#06B6D4',
  General: '#64748B',
};

export const BudgetPanel: React.FC<BudgetPanelProps> = ({
  budgets,
  recurringBills,
  transactions,
  accounts,
  loans = [],
  displayCurrency,
  usdToPhp,
  categorySpending: propCategorySpending,
  totalMonthSpent: propTotalMonthSpent,
}) => {
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [budgetLimitInput, setBudgetLimitInput] = useState('');
  const [addingBudget, setAddingBudget] = useState(false);
  const [newBudgetCategory, setNewBudgetCategory] = useState(EXPENSE_CATEGORIES[0]);
  const [newBudgetLimit, setNewBudgetLimit] = useState('');

  // Recurring bill form state
  const [addingRecurring, setAddingRecurring] = useState(false);
  const [recName, setRecName] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recCategory, setRecCategory] = useState<string>('Utilities');
  const [recAccountId, setRecAccountId] = useState<string>('gcash');
  const [recDueDate, setRecDueDate] = useState<string>('');

  const [paidFeedback, setPaidFeedback] = useState<string | null>(null);

  const accountMap = useMemo(() => {
    const map = new Map<string, Account>();
    accounts.forEach((a) => map.set(a.id, a));
    return map;
  }, [accounts]);

  // Use pre-aggregated category spending from deep Portfolio Valuation module when available
  const categorySpending = useMemo(() => {
    if (propCategorySpending) return propCategorySpending;
    const map = new Map<string, number>();
    transactions.forEach((tx) => {
      try {
        if (tx.type === 'expense' && isThisMonth(parseISO(tx.date))) {
          const amtDisp = convertCurrency(
            tx.amount,
            tx.currency,
            displayCurrency,
            usdToPhp
          );
          map.set(tx.category, (map.get(tx.category) || 0) + amtDisp);
        }
      } catch {
        // Ignore unparseable dates
      }
    });
    return map;
  }, [propCategorySpending, transactions, displayCurrency, usdToPhp]);

  const totalMonthSpent = useMemo(() => {
    if (propTotalMonthSpent !== undefined) return propTotalMonthSpent;
    let sum = 0;
    categorySpending.forEach((amt) => {
      sum += amt;
    });
    return sum;
  }, [propTotalMonthSpent, categorySpending]);

  // SVG Donut slices data
  const donutData = useMemo(() => {
    if (totalMonthSpent <= 0) return [];
    const items: { category: string; amount: number; percentage: number; color: string }[] = [];
    categorySpending.forEach((amt, cat) => {
      items.push({
        category: cat,
        amount: amt,
        percentage: Math.round((amt / totalMonthSpent) * 100),
        color: CATEGORY_COLORS[cat] || '#6366F1',
      });
    });
    return items.sort((a, b) => b.amount - a.amount);
  }, [categorySpending, totalMonthSpent]);

  // SVG Donut path calculation
  const donutPaths = useMemo(() => {
    let cumulative = 0;
    const radius = 38;
    const circumference = 2 * Math.PI * radius;

    return donutData.map((item) => {
      const strokeDasharray = `${(item.percentage / 100) * circumference} ${circumference}`;
      const strokeDashoffset = -((cumulative / 100) * circumference);
      cumulative += item.percentage;
      return {
        ...item,
        strokeDasharray,
        strokeDashoffset,
      };
    });
  }, [donutData]);

  const handleSaveBudgetLimit = async (b: Budget) => {
    const parsed = parseFloat(budgetLimitInput);
    if (Number.isFinite(parsed) && parsed > 0) {
      await db.budgets.update(b.id, { limitAmount: parsed });
    }
    setEditingBudgetId(null);
  };

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = parseFloat(newBudgetLimit);
    if (!Number.isFinite(limit) || limit <= 0) return;

    await db.budgets.put({
      id: `budget-${Date.now()}`,
      category: newBudgetCategory,
      limitAmount: limit,
      period: 'monthly',
    });
    setNewBudgetLimit('');
    setAddingBudget(false);
  };

  const handleDeleteBudget = async (id: string) => {
    await db.budgets.delete(id);
  };

  const handleMarkBillPaid = async (bill: RecurringBill) => {
    const acc = accountMap.get(bill.accountId) || accounts[0];
    const currency = acc?.currency || 'PHP';

    // 1. Log transaction
    await recordTransaction({
      amount: bill.amount,
      currency,
      type: 'expense',
      category: bill.category,
      sourceAccountId: bill.accountId,
      date: new Date().toISOString(),
      note: `Paid recurring bill: ${bill.name}`,
    });

    // 2. Advance due date to next cycle
    const nextDueIso = advanceRecurringDueDate(
      bill.nextDueDate,
      bill.recurrence
    );

    await db.recurring.update(bill.id, {
      nextDueDate: nextDueIso,
    });

    triggerHaptic('commit');
    setPaidFeedback(`Logged payment for "${bill.name}"`);
    setTimeout(() => setPaidFeedback(null), 3000);
  };

  const handleAddRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(recAmount);
    if (!recName.trim() || !Number.isFinite(amt) || amt <= 0 || !recDueDate)
      return;

    await db.recurring.put({
      id: `rec-${Date.now()}`,
      name: recName.trim(),
      amount: amt,
      category: recCategory,
      accountId: recAccountId,
      recurrence: 'monthly',
      nextDueDate: new Date(recDueDate).toISOString(),
    });

    setRecName('');
    setRecAmount('');
    setRecDueDate('');
    setAddingRecurring(false);
  };

  const handleDeleteRecurring = async (id: string) => {
    await db.recurring.delete(id);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-4 items-start">
      {/* 0. Kinsenas (15th / Month-End) Payday Cashflow Planner */}
      <KinsenasPlannerCard
        accounts={accounts}
        recurringBills={recurringBills}
        loans={loans}
        displayCurrency={displayCurrency}
        usdToPhp={usdToPhp}
      />

      {/* 1. Monthly Category Spending Donut Chart Card */}
      <div className="apple-glass-card p-4 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-1.5">
            <PieChart className="size-4 text-[#6366F1] dark:text-[#38BDF8]" />
            <h3 className="font-semibold text-xs text-[var(--text-primary)]">
              This Month's Spending
            </h3>
          </div>
          <span className="text-[10px] font-medium text-[var(--text-muted)]">
            {format(new Date(), 'MMMM yyyy')}
          </span>
        </div>

        {totalMonthSpent === 0 ? (
          <div className="py-6 text-center text-xs text-[var(--text-muted)]">
            No expenses recorded this month yet.
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-4">
            {/* SVG Donut Chart with center value */}
            <div className="relative size-32 shrink-0 flex items-center justify-center">
              <svg className="size-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="transparent"
                  stroke="currentColor"
                  strokeWidth="11"
                  className="text-[var(--bg-elevated)]"
                />
                {donutPaths.map((slice) => (
                  <circle
                    key={slice.category}
                    cx="50"
                    cy="50"
                    r="38"
                    fill="transparent"
                    stroke={slice.color}
                    strokeWidth="11"
                    strokeDasharray={slice.strokeDasharray}
                    strokeDashoffset={slice.strokeDashoffset}
                    strokeLinecap="round"
                    className="transition-[stroke-dashoffset] duration-250 ease-out"
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
                <span className="text-[10px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                  Total
                </span>
                <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums truncate max-w-[85px]">
                  {formatCurrency(totalMonthSpent, displayCurrency, {
                    compact: true,
                  })}
                </span>
              </div>
            </div>

            {/* Donut Legend */}
            <div className="w-full space-y-1.5">
              {donutData.slice(0, 4).map((slice) => (
                <div
                  key={slice.category}
                  className="flex items-center justify-between text-xs gap-2"
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-[var(--text-secondary)] truncate">
                      {slice.category}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatCurrency(slice.amount, displayCurrency)}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)] w-7 text-right">
                      {slice.percentage}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. Monthly Category Budgets Progress Card */}
      <div className="apple-glass-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <TrendingDown className="size-4 text-emerald-400" />
            <h3 className="font-semibold text-xs text-[var(--text-primary)]">
              Category Budgets
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setAddingBudget(true)}
            className="text-[11px] font-medium text-[#6366F1] dark:text-[#38BDF8] hover:underline flex items-center gap-0.5"
          >
            <Plus className="size-3" />
            Add
          </button>
        </div>

        {addingBudget && (
          <form
            onSubmit={handleAddBudget}
            className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-2.5 space-y-2 text-xs"
          >
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={newBudgetCategory}
                onChange={(e) => setNewBudgetCategory(e.target.value as any)}
                className="px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="any"
                value={newBudgetLimit}
                onChange={(e) => setNewBudgetLimit(e.target.value)}
                placeholder="Monthly limit (₱)"
                className="px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tabular-nums focus:outline-none"
                autoFocus
              />
            </div>
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setAddingBudget(false)}
                className="px-2 py-1 rounded bg-black/10 dark:bg-white/10 text-[11px] text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-[#6366F1] text-white font-semibold text-[11px]"
              >
                Save
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2.5">
          {budgets.map((b) => {
            const spent = categorySpending.get(b.category) || 0;
            const limitDisp = convertCurrency(
              b.limitAmount,
              'PHP',
              displayCurrency,
              usdToPhp
            );
            const pct = Math.min(
              100,
              Math.round((spent / (limitDisp || 1)) * 100)
            );
            const isExceeded = spent > limitDisp;
            const isWarning = pct >= 90;

            return (
              <div
                key={b.id}
                className="rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] p-3 text-xs space-y-1.5"
              >
                {/* Header Row: Category Badge & Delete */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="size-2 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          CATEGORY_COLORS[b.category] || '#6366F1',
                      }}
                    />
                    <span className="font-semibold text-[var(--text-primary)] text-xs">
                      {b.category}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {editingBudgetId === b.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="any"
                          value={budgetLimitInput}
                          onChange={(e) => setBudgetLimitInput(e.target.value)}
                          className="w-16 px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tabular-nums"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveBudgetLimit(b)}
                          className="p-1 rounded bg-emerald-500/20 text-emerald-400"
                        >
                          <Check className="size-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Edit ${b.category} limit`}
                        onClick={() => {
                          setBudgetLimitInput(String(b.limitAmount));
                          setEditingBudgetId(b.id);
                        }}
                        className="text-[10px] text-[var(--text-muted)] hover:text-[#6366F1] flex items-center gap-0.5 px-1 py-0.5 rounded hover:bg-[var(--bg-elevated)]"
                        title="Edit limit"
                      >
                        <Pencil className="size-2.5" />
                        Edit
                      </button>
                    )}

                    <button
                      type="button"
                      aria-label={`Delete ${b.category} budget`}
                      onClick={() => handleDeleteBudget(b.id)}
                      className="text-[var(--text-muted)] hover:text-rose-400 p-0.5"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                </div>

                {/* Amount Row: Spent vs Limit & Status */}
                <div className="flex items-baseline justify-between text-[11px] tabular-nums">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatCurrency(spent, displayCurrency)}{' '}
                    <span className="font-normal text-[var(--text-muted)]">
                      / {formatCurrency(limitDisp, displayCurrency)}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'text-[10px] font-medium',
                      isExceeded && 'text-rose-400 font-semibold',
                      isWarning && !isExceeded && 'text-amber-400',
                      !isWarning && !isExceeded && 'text-[var(--text-muted)]'
                    )}
                  >
                    {isExceeded
                      ? `Over by ${formatCurrency(spent - limitDisp, displayCurrency)}`
                      : `${formatCurrency(limitDisp - spent, displayCurrency)} left`}
                  </span>
                </div>

                {/* Visual Progress Bar: green -> yellow (>=75%) -> red (>=90%) */}
                <div className="pt-0.5">
                  <div className="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-[width] duration-250 ease-out',
                        pct < 75 && 'bg-emerald-500',
                        pct >= 75 && pct < 90 && 'bg-amber-400',
                        pct >= 90 && 'bg-rose-500'
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-[var(--text-muted)] tabular-nums">
                    <span>{pct}% spent</span>
                    <span>Monthly</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2.5 OLA & Installment Loans */}
      <OlaLoansCard
        loans={loans}
        accounts={accounts}
        displayCurrency={displayCurrency}
        usdToPhp={usdToPhp}
      />

      {/* 3. Upcoming Recurring Bills Card */}
      <div className="apple-glass-card p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Calendar className="size-4 text-[#38BDF8]" />
            <h3 className="font-semibold text-xs text-[var(--text-primary)]">
              Upcoming Recurring Bills
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setAddingRecurring(true)}
            className="text-[11px] font-medium text-[#6366F1] dark:text-[#38BDF8] hover:underline flex items-center gap-0.5"
          >
            <Plus className="size-3" />
            Add
          </button>
        </div>

        {paidFeedback && (
          <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-xs flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 shrink-0" />
            <span>{paidFeedback}</span>
          </div>
        )}

        {addingRecurring && (
          <form
            onSubmit={handleAddRecurring}
            className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-2.5 space-y-2 text-xs"
          >
            <input
              type="text"
              value={recName}
              onChange={(e) => setRecName(e.target.value)}
              placeholder="Bill name (e.g. Converge Fiber)"
              className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
              autoFocus
            />
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                step="any"
                value={recAmount}
                onChange={(e) => setRecAmount(e.target.value)}
                placeholder="Amount (₱)"
                className="px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tabular-nums focus:outline-none"
              />
              <input
                type="date"
                value={recDueDate}
                onChange={(e) => setRecDueDate(e.target.value)}
                className="px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <select
                value={recCategory}
                onChange={(e) => setRecCategory(e.target.value)}
                className="px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={recAccountId}
                onChange={(e) => setRecAccountId(e.target.value)}
                className="px-2 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] focus:outline-none"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setAddingRecurring(false)}
                className="px-2 py-1 rounded bg-black/10 dark:bg-white/10 text-[11px] text-[var(--text-secondary)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 rounded bg-[#38BDF8] text-slate-950 font-semibold text-[11px]"
              >
                Save Bill
              </button>
            </div>
          </form>
        )}

        <div className="space-y-2">
          {recurringBills.map((bill) => {
            const acc = accountMap.get(bill.accountId);
            const dueDate = parseISO(bill.nextDueDate);
            const daysLeft = differenceInDays(dueDate, new Date());
            const dispAmount = convertCurrency(
              bill.amount,
              acc?.currency || 'PHP',
              displayCurrency,
              usdToPhp
            );

            return (
              <div
                key={bill.id}
                className="rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] p-2.5 text-xs flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text-primary)] truncate">
                    {bill.name}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span>{acc?.name || 'Bank'}</span>
                    <span>•</span>
                    <span>{getCadenceLabel(bill.recurrence)}</span>
                    <span>•</span>
                    <span
                      className={cn(
                        daysLeft <= 3 ? 'text-amber-400 font-medium' : ''
                      )}
                    >
                      {daysLeft === 0
                        ? 'Due today'
                        : daysLeft > 0
                        ? `Due in ${daysLeft}d (${format(dueDate, 'MMM d')})`
                        : `Overdue (${format(dueDate, 'MMM d')})`}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-[var(--text-primary)] tabular-nums">
                    {formatCurrency(dispAmount, displayCurrency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleMarkBillPaid(bill)}
                    className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-semibold text-emerald-400 flex items-center gap-1 transition-transform duration-160 active:scale-[0.97]"
                    title="Log payment to ledger and roll to next cycle"
                  >
                    <Check className="size-3" />
                    <span>Pay</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${bill.name}`}
                    onClick={() => handleDeleteRecurring(bill.id)}
                    className="text-[var(--text-muted)] hover:text-rose-400 p-0.5 transition-transform duration-120 active:scale-[0.95]"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
