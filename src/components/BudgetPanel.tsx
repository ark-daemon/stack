import React, { useState, useMemo } from 'react';
import {
  PieChart,
  Plus,
  Pencil,
  Check,
  Calendar,
  CheckCircle2,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import { isThisMonth, parseISO, format, differenceInDays } from 'date-fns';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@ui-sdk/react/alert-dialog';
import { Button } from '@ui-sdk/react/button';
import { DateInput } from '@ui-sdk/react/date-input';
import { Field, FieldLabel } from '@ui-sdk/react/field';
import { Input } from '@ui-sdk/react/input';
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input';
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
} from '@ui-sdk/react/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select';
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from '@ui-sdk/react/slider';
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
  queuePendingRemoteDelete,
  scheduleBackgroundAutoSync,
} from '../services/sync';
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
  mode?: 'all' | 'budgets' | 'bills' | 'recurring';
}

const CATEGORY_COLORS: Record<string, string> = {
  'Food & Dining': '#F59E0B',
  Transportation: '#0284C7',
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
  mode = 'all',
}) => {
  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);
  const [budgetLimitInput, setBudgetLimitInput] = useState<number | null>(null);
  const [addingBudget, setAddingBudget] = useState(false);
  const [newBudgetCategory, setNewBudgetCategory] = useState<string>(
    EXPENSE_CATEGORIES[0]
  );
  const [newBudgetLimit, setNewBudgetLimit] = useState<number | null>(5000);

  const [addingRecurring, setAddingRecurring] = useState(false);
  const [recName, setRecName] = useState('');
  const [recAmount, setRecAmount] = useState<number | null>(null);
  const [recCategory, setRecCategory] = useState<string>('Utilities');
  const [recAccountId, setRecAccountId] = useState<string>('gcash');
  const [recDueDate, setRecDueDate] = useState<string | null>(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
  );

  const [paidFeedback, setPaidFeedback] = useState<string | null>(null);

  const accountMap = useMemo(() => {
    const map = new Map<string, Account>();
    accounts.forEach((a) => map.set(a.id, a));
    return map;
  }, [accounts]);

  const categoryItems = useMemo(
    () => EXPENSE_CATEGORIES.map((c) => ({ value: c, label: c })),
    []
  );

  const accountItems = useMemo(
    () => accounts.map((a) => ({ value: a.id, label: a.name })),
    [accounts]
  );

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

  const donutData = useMemo(() => {
    if (totalMonthSpent <= 0) return [];
    const items: { category: string; amount: number; percentage: number; color: string }[] = [];
    categorySpending.forEach((amt, cat) => {
      items.push({
        category: cat,
        amount: amt,
        percentage: Math.round((amt / totalMonthSpent) * 100),
        color: CATEGORY_COLORS[cat] || '#234E68',
      });
    });
    return items.sort((a, b) => b.amount - a.amount);
  }, [categorySpending, totalMonthSpent]);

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
    const parsed = budgetLimitInput;
    if (parsed !== null && Number.isFinite(parsed) && parsed > 0) {
      await db.budgets.update(b.id, { limitAmount: parsed });
      scheduleBackgroundAutoSync();
    }
    setEditingBudgetId(null);
  };

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = newBudgetLimit;
    if (limit === null || !Number.isFinite(limit) || limit <= 0) return;

    await db.budgets.put({
      id: `budget-${Date.now()}`,
      category: newBudgetCategory,
      limitAmount: limit,
      period: 'monthly',
    });
    scheduleBackgroundAutoSync();
    setNewBudgetLimit(5000);
    setAddingBudget(false);
  };

  const handleDeleteBudget = async (id: string) => {
    await db.budgets.delete(id);
    await queuePendingRemoteDelete('budgets', id);
    scheduleBackgroundAutoSync();
  };

  const handleMarkBillPaid = async (bill: RecurringBill) => {
    const acc = accountMap.get(bill.accountId) || accounts[0];
    const currency = acc?.currency || 'PHP';

    await recordTransaction({
      amount: bill.amount,
      currency,
      type: 'expense',
      category: bill.category,
      sourceAccountId: bill.accountId,
      date: new Date().toISOString(),
      note: `Paid recurring bill: ${bill.name}`,
    });

    const nextDueIso = advanceRecurringDueDate(
      bill.nextDueDate,
      bill.recurrence
    );

    await db.recurring.update(bill.id, {
      nextDueDate: nextDueIso,
    });
    scheduleBackgroundAutoSync();

    triggerHaptic('commit');
    setPaidFeedback(`Logged payment for "${bill.name}"`);
    setTimeout(() => setPaidFeedback(null), 3000);
  };

  const handleAddRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = recAmount;
    if (
      !recName.trim() ||
      amt === null ||
      !Number.isFinite(amt) ||
      amt <= 0 ||
      !recDueDate
    ) {
      return;
    }

    await db.recurring.put({
      id: `rec-${Date.now()}`,
      name: recName.trim(),
      amount: amt,
      category: recCategory,
      accountId: recAccountId,
      recurrence: 'monthly',
      nextDueDate: new Date(recDueDate).toISOString(),
    });
    scheduleBackgroundAutoSync();

    setRecName('');
    setRecAmount(null);
    setRecDueDate(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
    setAddingRecurring(false);
  };

  const handleDeleteRecurring = async (id: string) => {
    await db.recurring.delete(id);
    await queuePendingRemoteDelete('recurring', id);
    scheduleBackgroundAutoSync();
  };

  const showBudgets = mode === 'all' || mode === 'budgets';
  const showRecurringWidgets = mode === 'all' || mode === 'recurring';
  const showRecurringBills =
    mode === 'all' || mode === 'recurring' || mode === 'bills';
  const sliderLimitPhp = Math.min(50000, Math.max(500, Math.round(newBudgetLimit ?? 5000)));

  return (
    <div className="space-y-4">
      {showRecurringWidgets && (
        <KinsenasPlannerCard
          accounts={accounts}
          recurringBills={recurringBills}
          loans={loans}
          displayCurrency={displayCurrency}
          usdToPhp={usdToPhp}
        />
      )}

      {showBudgets && (
        <div className="apple-glass-card p-5 shadow-sm overflow-hidden">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <PieChart className="size-4 text-[var(--brand-primary)] shrink-0" />
              <h3 className="font-semibold text-sm text-[var(--text-primary)]">
                This Month&apos;s Spending
              </h3>
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {format(new Date(), 'MMMM yyyy')}
            </span>
          </div>

          {totalMonthSpent === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">
              No expenses recorded this month yet.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-5">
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
                  <span className="text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wider">
                    Total
                  </span>
                  <span className="text-xs font-bold text-[var(--text-primary)] tabular-nums truncate max-w-[88px]">
                    {formatCurrency(totalMonthSpent, displayCurrency, {
                      compact: true,
                    })}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-w-0 w-full space-y-2">
                {donutData.slice(0, 5).map((slice) => (
                  <div
                    key={slice.category}
                    className="flex items-center justify-between text-xs gap-3"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="size-2.5 rounded-full shrink-0"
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
                      <span className="text-xs text-[var(--text-muted)] w-9 text-right">
                        {slice.percentage}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {showBudgets && (
        <div className="apple-glass-card p-5 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingDown className="size-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="font-semibold text-sm text-[var(--text-primary)]">
                Category Budgets
              </h3>
            </div>
            <Button
              type="button"
              onClick={() => setAddingBudget(true)}
              className="btn-auto h-auto px-2.5 py-1 rounded-lg bg-transparent border-0 text-xs font-semibold text-[var(--brand-primary)] hover:underline flex items-center gap-1"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Add category budget</span>
            </Button>
          </div>

          {addingBudget && (
            <form
              onSubmit={handleAddBudget}
              className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3.5 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Field>
                  <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                    Budget category
                  </FieldLabel>
                  <Select
                    value={newBudgetCategory}
                    onValueChange={(v) => v && setNewBudgetCategory(v)}
                    items={categoryItems}
                  >
                    <SelectTrigger className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categoryItems.map((cat) => (
                        <SelectItem key={cat.value} value={cat.value}>
                          <SelectItemIndicator />
                          {cat.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <Field>
                  <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                    Monthly limit (₱)
                  </FieldLabel>
                  <NumberInput
                    value={newBudgetLimit}
                    onValueChange={(v) => setNewBudgetLimit(v)}
                    min={1}
                    step={0.01}
                  >
                    <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                      <NumberInputDecrement aria-label="Decrease monthly budget limit" />
                      <NumberInputControl
                        placeholder="5000"
                        className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                      />
                      <NumberInputIncrement aria-label="Increase monthly budget limit" />
                    </NumberInputGroup>
                  </NumberInput>
                </Field>
              </div>

              <Field>
                <Slider
                  value={sliderLimitPhp}
                  onValueChange={(v) =>
                    setNewBudgetLimit(Array.isArray(v) ? v[0] : v)
                  }
                  min={500}
                  max={50000}
                  step={500}
                >
                  <div className="flex items-center justify-between text-xs">
                    <FieldLabel className="text-[var(--text-muted)]">
                      Monthly budget limit slider
                    </FieldLabel>
                    <SliderValue
                      aria-label="Monthly budget slider value"
                      className="font-semibold text-[var(--brand-primary)] tabular-nums"
                    >
                      {formatCurrency(
                        convertCurrency(
                          newBudgetLimit ?? 0,
                          'PHP',
                          displayCurrency,
                          usdToPhp
                        ),
                        displayCurrency
                      )}
                    </SliderValue>
                  </div>
                  <SliderControl className="mt-2">
                    <SliderTrack>
                      <SliderIndicator />
                      <SliderThumb />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </Field>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => setAddingBudget(false)}
                  className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
                >
                  Cancel budget
                </Button>
                <Button
                  type="submit"
                  className="btn-auto h-auto px-3.5 py-1.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] font-semibold text-xs border-0"
                >
                  Save budget
                </Button>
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
                  className="rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] p-3.5 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="size-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            CATEGORY_COLORS[b.category] || '#234E68',
                        }}
                      />
                      <span className="font-semibold text-[var(--text-primary)] text-sm">
                        {b.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {editingBudgetId === b.id ? (
                        <div className="flex items-center gap-1.5">
                          <Field className="w-28">
                            <FieldLabel className="sr-only">
                              {b.category} monthly limit
                            </FieldLabel>
                            <NumberInput
                              value={budgetLimitInput}
                              onValueChange={(v) => setBudgetLimitInput(v)}
                              min={1}
                              step={0.01}
                            >
                              <NumberInputGroup className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg">
                                <NumberInputControl className="w-full text-xs text-[var(--text-primary)] tabular-nums" />
                              </NumberInputGroup>
                            </NumberInput>
                          </Field>
                          <Button
                            type="button"
                            aria-label={`Apply ${b.category} limit`}
                            onClick={() => handleSaveBudgetLimit(b)}
                            className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-0"
                          >
                            <Check className="size-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          type="button"
                          onClick={() => {
                            setBudgetLimitInput(b.limitAmount);
                            setEditingBudgetId(b.id);
                          }}
                          className="btn-auto h-auto text-xs text-[var(--text-muted)] hover:text-[var(--brand-primary)] flex items-center gap-1 px-2 py-1 rounded-md bg-transparent border-0 hover:bg-[var(--bg-elevated)]"
                          title="Edit limit"
                        >
                          <Pencil className="size-3" aria-hidden="true" />
                          <span>Edit</span>
                          <span className="sr-only">{b.category} limit</span>
                        </Button>
                      )}

                      <AlertDialog>
                        <AlertDialogTrigger
                          aria-label={`Delete ${b.category} budget`}
                          className="text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded-md bg-transparent border-0"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </AlertDialogTrigger>
                        <AlertDialogBackdrop />
                        <AlertDialogContent className="p-5 max-w-sm">
                          <AlertDialogTitle>
                            Delete {b.category} budget?
                          </AlertDialogTitle>
                          <AlertDialogDescription>
                            Removes the monthly spending cap for {b.category}.
                          </AlertDialogDescription>
                          <div className="mt-4 flex justify-end gap-2">
                            <AlertDialogClose className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                              Cancel
                            </AlertDialogClose>
                            <AlertDialogClose
                              value="confirm"
                              data-agent-confirm={`Deletes the ${b.category} monthly budget`}
                              action={() => handleDeleteBudget(b.id)}
                              className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold border-0"
                            >
                              Confirm budget removal
                            </AlertDialogClose>
                          </div>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  </div>

                  <div className="flex items-baseline justify-between text-xs tabular-nums">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatCurrency(spent, displayCurrency)}{' '}
                      <span className="font-normal text-[var(--text-muted)]">
                        / {formatCurrency(limitDisp, displayCurrency)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        isExceeded && 'text-rose-600 dark:text-rose-400 font-semibold',
                        isWarning && !isExceeded && 'text-amber-600 dark:text-amber-400',
                        !isWarning && !isExceeded && 'text-[var(--text-muted)]'
                      )}
                    >
                      {isExceeded
                        ? `Over by ${formatCurrency(spent - limitDisp, displayCurrency)}`
                        : `${formatCurrency(limitDisp - spent, displayCurrency)} left`}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <Progress value={pct} max={100}>
                      <ProgressLabel className="sr-only">
                        {b.category} budget usage
                      </ProgressLabel>
                      <ProgressTrack className="h-2 rounded-full bg-[var(--bg-elevated)]">
                        <ProgressIndicator
                          className={cn(
                            'rounded-full',
                            pct < 75 && 'bg-emerald-500',
                            pct >= 75 && pct < 90 && 'bg-amber-400',
                            pct >= 90 && 'bg-rose-500'
                          )}
                        />
                      </ProgressTrack>
                    </Progress>
                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                      <span>{pct}% spent</span>
                      <span>Monthly</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showRecurringWidgets && (
        <OlaLoansCard
          loans={loans}
          accounts={accounts}
          displayCurrency={displayCurrency}
          usdToPhp={usdToPhp}
        />
      )}

      {showRecurringBills && (
        <div className="apple-glass-card p-5 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="size-4 text-[var(--brand-primary)]" />
              <h3 className="font-semibold text-sm text-[var(--text-primary)]">
                Upcoming Recurring Bills
              </h3>
            </div>
            <Button
              type="button"
              onClick={() => setAddingRecurring(true)}
              className="btn-auto h-auto px-2.5 py-1 rounded-lg bg-transparent border-0 text-xs font-semibold text-[var(--brand-primary)] hover:underline flex items-center gap-1"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>Add recurring bill</span>
            </Button>
          </div>

          {paidFeedback && (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400 text-xs flex items-center gap-1.5">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{paidFeedback}</span>
            </div>
          )}

          {addingRecurring && (
            <form
              onSubmit={handleAddRecurring}
              className="rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] p-3.5 space-y-3 text-xs"
            >
              <Field>
                <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                  Bill name
                </FieldLabel>
                <Input
                  type="text"
                  value={recName}
                  onValueChange={setRecName}
                  placeholder="Bill name (e.g. Converge Fiber)"
                  className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Field>
                  <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                    Bill amount (₱)
                  </FieldLabel>
                  <NumberInput
                    value={recAmount}
                    onValueChange={(v) => setRecAmount(v)}
                    min={0}
                    step={0.01}
                  >
                    <NumberInputGroup className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg">
                      <NumberInputDecrement aria-label="Decrease bill amount" />
                      <NumberInputControl
                        placeholder="1500"
                        className="w-full text-xs text-[var(--text-primary)] tabular-nums"
                      />
                      <NumberInputIncrement aria-label="Increase bill amount" />
                    </NumberInputGroup>
                  </NumberInput>
                </Field>

                <Field>
                  <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                    Next bill due date
                  </FieldLabel>
                  <DateInput
                    value={recDueDate}
                    onValueChange={(v) => setRecDueDate(v)}
                    className="w-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-primary)]"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Field>
                  <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                    Bill category
                  </FieldLabel>
                  <Select
                    value={recCategory}
                    onValueChange={(v) => v && setRecCategory(v)}
                    items={categoryItems}
                  >
                    <SelectTrigger className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {categoryItems.map((c) => (
                        <SelectItem key={c.value} value={c.value}>
                          <SelectItemIndicator />
                          {c.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel className="text-xs font-medium text-[var(--text-muted)]">
                    Pay bill from account
                  </FieldLabel>
                  <Select
                    value={recAccountId}
                    onValueChange={(v) => v && setRecAccountId(v)}
                    items={accountItems}
                  >
                    <SelectTrigger className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {accountItems.map((a) => (
                        <SelectItem key={a.value} value={a.value}>
                          <SelectItemIndicator />
                          {a.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  onClick={() => setAddingRecurring(false)}
                  className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]"
                >
                  Cancel bill
                </Button>
                <Button
                  type="submit"
                  className="btn-auto h-auto px-3.5 py-1.5 rounded-lg bg-[var(--brand-primary)] text-[var(--ui-primary-foreground)] font-semibold text-xs border-0"
                >
                  Save Bill
                </Button>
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
                  className="rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] p-3 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-[var(--text-primary)] truncate">
                      {bill.name}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>{acc?.name || 'Bank'}</span>
                      <span>•</span>
                      <span>{getCadenceLabel(bill.recurrence)}</span>
                      <span>•</span>
                      <span
                        className={cn(
                          daysLeft <= 3
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : ''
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
                    <Button
                      type="button"
                      onClick={() => handleMarkBillPaid(bill)}
                      className="btn-auto h-auto px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1"
                      title="Log payment to ledger and roll to next cycle"
                    >
                      <Check className="size-3.5" aria-hidden="true" />
                      <span>Pay</span>
                      <span className="sr-only"> {bill.name}</span>
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger
                        aria-label={`Delete ${bill.name} recurring bill`}
                        className="text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded-md bg-transparent border-0"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </AlertDialogTrigger>
                      <AlertDialogBackdrop />
                      <AlertDialogContent className="p-5 max-w-sm">
                        <AlertDialogTitle>Delete {bill.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Removes this recurring bill schedule. Past transactions stay intact.
                        </AlertDialogDescription>
                        <div className="mt-4 flex justify-end gap-2">
                          <AlertDialogClose className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-primary)]">
                            Cancel
                          </AlertDialogClose>
                          <AlertDialogClose
                            value="confirm"
                            data-agent-confirm={`Deletes the ${bill.name} recurring bill`}
                            action={() => handleDeleteRecurring(bill.id)}
                            className="btn-auto h-auto px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold border-0"
                          >
                            Confirm bill removal
                          </AlertDialogClose>
                        </div>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
