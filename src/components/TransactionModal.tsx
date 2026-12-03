import React, {useEffect, useMemo, useState} from 'react';
import {Clock, Plus, Repeat, Scale, ShieldCheck, Trash2} from './icons';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {formatHoursOfWork, resolveEffectiveHourlyRate} from '../lib/financeMetrics';
import {
  advanceDateByCadence,
  formatCurrency,
  formatLongDate,
  formatShortDate,
  getTodayISO,
} from '../lib/format';
import {convertAmount} from '../lib/fx';
import {triggerHaptic} from '../lib/haptics';
import {evaluateAmountExpression, hasMathOperator} from '../lib/quickEntry';
import {findMatchingRecurringItem} from '../lib/recurring';
import {prioritizeExpenseCategories} from '../lib/seedData';
import {
  CATEGORY_COLOR_META,
  CURRENCIES,
  LIMITS,
  RECURRING_CADENCE_META,
  type CurrencyCode,
  type RecurringCadence,
  type Transaction,
  type TransactionType,
} from '../types/finance';
import {
  buildAccountSelectGroups,
  buildCategorySelectOptions,
  buildCurrencyOptions,
} from '../lib/selectOptions';
import {CategoryIcon} from './CategoryIcon';
import {DatePicker} from './DatePicker';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';

interface TransactionModalProps {
  open: boolean;
  editing?: Transaction | null;
  defaultMonthKey?: string;
  defaultScope?: 'mine' | 'together';
  defaultType?: TransactionType;
  defaultToAccountId?: string;
  defaultAmount?: number;
  defaultCurrency?: CurrencyCode;
  onClose: () => void;
}

const CADENCE_KEYS = Object.keys(RECURRING_CADENCE_META) as RecurringCadence[];

export const TransactionModal: React.FC<TransactionModalProps> = ({
  open,
  editing,
  defaultMonthKey,
  defaultScope = 'mine',
  defaultType = 'expense',
  defaultToAccountId,
  defaultAmount,
  defaultCurrency,
  onClose,
}) => {
  const {
    user,
    profile,
    accounts,
    creditCards,
    categories,
    transactions,
    recurringItems,
    currency,
    fxRates,
    togetherSpace,
    saveTransaction,
    deleteTransaction,
  } = useFinance();
  const {showToast} = useToast();

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [txCurrency, setTxCurrency] = useState<CurrencyCode>(currency);
  const [merchant, setMerchant] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [incomeSource, setIncomeSource] = useState('Salary & Income');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [receivedAmount, setReceivedAmount] = useState('');
  const [transferFee, setTransferFee] = useState('');
  const [expenseFee, setExpenseFee] = useState('');
  const [showExpenseFee, setShowExpenseFee] = useState(false);
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [tagsRaw, setTagsRaw] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [cadence, setCadence] = useState<RecurringCadence>('monthly');
  const [keepOpenAfterSave, setKeepOpenAfterSave] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const currencySymbol = CURRENCIES.find((c) => c.code === txCurrency)?.symbol ?? '₱';
  const isReadOnlyMemberTx = Boolean(editing && user && editing.ownerId !== user.uid);
  const matchingRecurring = useMemo(
    () => findMatchingRecurringItem(editing, recurringItems),
    [editing, recurringItems]
  );
  const previewNextDueDate = useMemo(
    () => advanceDateByCadence(date || getTodayISO(), cadence),
    [date, cadence]
  );

  const evaluatedAmount = useMemo(() => {
    const mathVal = evaluateAmountExpression(amount);
    if (mathVal !== null) return mathVal;
    const plain = parseFloat(amount);
    return Number.isFinite(plain) && plain > 0 ? plain : 0;
  }, [amount]);

  const effectiveHourlyRate = useMemo(
    () => resolveEffectiveHourlyRate(profile),
    [profile]
  );
  const hoursOfWorkLabel = useMemo(() => {
    if (type !== 'expense' || !profile?.showHoursOfWork || !effectiveHourlyRate || evaluatedAmount <= 0) {
      return null;
    }
    const baseAmt = convertAmount(evaluatedAmount, txCurrency, currency, fxRates);
    return formatHoursOfWork(baseAmt, effectiveHourlyRate);
  }, [type, profile?.showHoursOfWork, effectiveHourlyRate, evaluatedAmount, txCurrency, currency, fxRates]);

  const parsedTransferFee = useMemo(() => {
    if (type !== 'transfer') return 0;
    const n = evaluateAmountExpression(transferFee) ?? parseFloat(transferFee);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(LIMITS.AMOUNT_MAX, Math.round(n * 100) / 100);
  }, [type, transferFee]);

  const parsedExpenseFee = useMemo(() => {
    if (type !== 'expense') return 0;
    const n = evaluateAmountExpression(expenseFee) ?? parseFloat(expenseFee);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(LIMITS.AMOUNT_MAX, Math.round(n * 100) / 100);
  }, [type, expenseFee]);

  const expenseCategories = useMemo(
    () => prioritizeExpenseCategories(categories, profile?.pinnedCategoryIds),
    [categories, profile?.pinnedCategoryIds]
  );
  const visibleExpenseTileCategories = useMemo(() => {
    const base = expenseCategories.slice(0, 9);
    const activeCat = expenseCategories.find((c) => c.id === categoryId);
    if (activeCat && !base.some((c) => c.id === activeCat.id)) {
      return [...base.slice(0, 8), activeCat];
    }
    return base;
  }, [expenseCategories, categoryId]);

  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);
  const categoryOptions = useMemo(
    () => buildCategorySelectOptions(expenseCategories, {includeFallbackGeneral: true}),
    [expenseCategories]
  );

  const recentTags = useMemo(() => {
    const counts = new Map<string, {count: number; latestDate: string}>();
    for (const tx of transactions) {
      for (const rawTag of tx.tags ?? []) {
        const tag = rawTag.replace(/^#/, '').trim().toLowerCase();
        if (!tag) continue;
        const prev = counts.get(tag);
        if (!prev || tx.date > prev.latestDate) {
          counts.set(tag, {count: (prev?.count ?? 0) + 1, latestDate: tx.date});
        } else {
          prev.count += 1;
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1].count - a[1].count || b[1].latestDate.localeCompare(a[1].latestDate))
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [transactions]);

  const activeTagsList = useMemo(
    () =>
      tagsRaw
        .split(/[\s,]+/)
        .map((t) => t.replace(/^#/, '').trim().toLowerCase())
        .filter(Boolean),
    [tagsRaw]
  );

  const toggleTagChip = (tag: string) => {
    triggerHaptic('selection');
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    if (activeTagsList.includes(clean)) {
      const next = activeTagsList.filter((t) => t !== clean);
      setTagsRaw(next.map((t) => `#${t}`).join(' '));
    } else {
      const next = [...activeTagsList, clean].slice(0, LIMITS.MAX_TAGS);
      setTagsRaw(next.map((t) => `#${t}`).join(' '));
    }
  };
  const cadenceOptions = useMemo(
    () =>
      CADENCE_KEYS.map((key) => ({
        value: key,
        label: RECURRING_CADENCE_META[key].label,
      })),
    []
  );
  const fromAccountGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts,
        creditCards,
        togetherSpaceName: togetherSpace?.name,
        emptyOptionLabel: 'Select source account',
      }),
    [accounts, creditCards, togetherSpace?.name]
  );
  const toAccountGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts,
        creditCards,
        togetherSpaceName: togetherSpace?.name,
        excludeId: accountId,
        emptyOptionLabel: 'Select destination account',
      }),
    [accounts, creditCards, togetherSpace?.name, accountId]
  );
  const linkedAccountGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts,
        creditCards,
        togetherSpaceName: togetherSpace?.name,
        emptyOptionLabel: 'No linked account',
      }),
    [accounts, creditCards, togetherSpace?.name]
  );

  const allSelectableAccounts = useMemo(
    () => [
      ...accounts.map((a) => ({
        id: a.id,
        name: a.name,
        currency: a.currency,
        isCreditCard: false,
      })),
      ...creditCards.map((c) => ({
        id: c.id,
        name: c.name,
        currency: c.currency,
        isCreditCard: true,
      })),
    ],
    [accounts, creditCards]
  );

  const fromAccount = allSelectableAccounts.find((a) => a.id === accountId);
  const toAccount = allSelectableAccounts.find((a) => a.id === toAccountId);

  const autoConvertedToAmount = useMemo(() => {
    const num = evaluatedAmount;
    if (!toAccount || !Number.isFinite(num) || num <= 0) return 0;
    if (txCurrency === toAccount.currency) return num;
    return Math.round(convertAmount(num, txCurrency, toAccount.currency, fxRates) * 100) / 100;
  }, [evaluatedAmount, txCurrency, toAccount, fxRates]);

  useEffect(() => {
    if (!open) return;
    setError('');
    setKeepOpenAfterSave(false);
    if (editing) {
      setType(editing.type);
      setAmount(String(editing.amount));
      setTxCurrency(editing.currency ?? currency);
      setMerchant(editing.merchant);
      setCategoryId(editing.categoryId);
      setIncomeSource(editing.type === 'income' ? editing.categoryName : 'Salary & Income');
      setAccountId(editing.accountId ?? '');
      setToAccountId(editing.toAccountId ?? '');
      setReceivedAmount(editing.toAmount ? String(editing.toAmount) : '');
      setTransferFee(editing.transferFee && editing.transferFee > 0 ? String(editing.transferFee) : '');
      const hasFee = Boolean(editing.fee && editing.fee > 0);
      setExpenseFee(hasFee ? String(editing.fee) : '');
      setShowExpenseFee(hasFee);
      setScope(editing.scope ?? 'mine');
      setTagsRaw((editing.tags ?? []).map((t) => `#${t}`).join(' '));
      setDate(editing.date);
      setNote(editing.note);
      setIsRecurring(false);
      setCadence('monthly');
    } else {
      setType(defaultType);
      setAmount(defaultAmount && defaultAmount > 0 ? String(defaultAmount) : '');
      setTxCurrency(defaultCurrency ?? currency);
      setMerchant('');
      setCategoryId(expenseCategories[0]?.id ?? 'general');
      setIncomeSource('Salary & Income');
      const fallbackFrom =
        accounts.find((a) => a.id !== defaultToAccountId)?.id ?? accounts[0]?.id ?? '';
      const fallbackTo =
        defaultToAccountId ||
        accounts.find((a) => a.id !== fallbackFrom)?.id ||
        creditCards[0]?.id ||
        '';
      setAccountId(fallbackFrom);
      setToAccountId(fallbackTo);
      setReceivedAmount('');
      setTransferFee('');
      setExpenseFee('');
      setShowExpenseFee(false);
      setScope(defaultScope === 'together' && togetherSpace ? 'together' : 'mine');
      setTagsRaw('');
      const today = getTodayISO();
      setDate(
        defaultMonthKey && !today.startsWith(defaultMonthKey)
          ? `${defaultMonthKey}-15`
          : today
      );
      setNote('');
      setIsRecurring(false);
      setCadence('monthly');
    }
  }, [
    open,
    editing,
    categories,
    expenseCategories,
    accounts,
    creditCards,
    currency,
    defaultMonthKey,
    defaultScope,
    defaultType,
    defaultToAccountId,
    defaultAmount,
    defaultCurrency,
    togetherSpace,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnlyMemberTx) return;
    const numericAmount = evaluatedAmount;
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid amount or math expression greater than zero.');
      return;
    }

    if (type === 'transfer') {
      if (!fromAccount || !toAccount) {
        setError('Choose both a source and destination account.');
        return;
      }
      if (fromAccount.id === toAccount.id) {
        setError('Source and destination accounts must be different.');
        return;
      }
    } else if (!merchant.trim()) {
      setError(type === 'income' ? 'Enter a source or payer name.' : 'Enter a merchant or title.');
      return;
    }

    const parsedTags = tagsRaw
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#/, '').trim().toLowerCase())
      .filter(Boolean)
      .slice(0, LIMITS.MAX_TAGS);

    const parsedReceived = parseFloat(receivedAmount);
    const finalToAmount =
      type === 'transfer'
        ? Number.isFinite(parsedReceived) && parsedReceived > 0
          ? parsedReceived
          : autoConvertedToAmount || numericAmount
        : undefined;

    setSaving(true);
    setError('');
    try {
      const selectedCat = categories.find((c) => c.id === categoryId);
      const resolvedMerchant =
        type === 'transfer' && fromAccount && toAccount
          ? merchant.trim() ||
            (toAccount.isCreditCard
              ? `Card Payment · ${fromAccount.name} → ${toAccount.name}`
              : `Transfer ${fromAccount.name} → ${toAccount.name}`)
          : merchant.trim();

      await saveTransaction(
        {
          type,
          amount: numericAmount,
          currency: txCurrency,
          categoryId:
            type === 'transfer'
              ? 'transfer'
              : type === 'income'
                ? selectedCat?.categoryType === 'income'
                  ? selectedCat.id
                  : 'income'
                : selectedCat?.id ?? 'general',
          categoryName:
            type === 'transfer'
              ? 'Transfer'
              : type === 'income'
                ? incomeSource.trim() || 'Salary & Income'
                : selectedCat?.name ?? 'General',
          merchant: resolvedMerchant,
          note: note.trim(),
          date,
          accountId: fromAccount?.id,
          accountName: fromAccount?.name,
          toAccountId: type === 'transfer' ? toAccount?.id : undefined,
          toAccountName: type === 'transfer' ? toAccount?.name : undefined,
          toAmount: finalToAmount,
          toCurrency: type === 'transfer' ? toAccount?.currency : undefined,
          transferFee: type === 'transfer' && parsedTransferFee > 0 ? parsedTransferFee : undefined,
          fee:
            type === 'expense' && !editing?.isReconciliation && parsedExpenseFee > 0
              ? parsedExpenseFee
              : undefined,
          isReconciliation: editing?.isReconciliation,
          tags: parsedTags,
          scope: editing ? editing.scope ?? 'mine' : scope,
          recurringCadence: type !== 'transfer' && isRecurring ? cadence : undefined,
        },
        editing?.id,
        editing?.scope
      );
      showToast(
        editing
          ? type !== 'transfer' && isRecurring
            ? `Updated ${resolvedMerchant} & added ${RECURRING_CADENCE_META[cadence].shortLabel.toLowerCase()} recurring schedule`
            : `Updated ${resolvedMerchant}`
          : type === 'transfer'
            ? `Transfer recorded · ${formatCurrency(numericAmount, txCurrency)}`
            : `Logged ${formatCurrency(numericAmount, txCurrency)} · ${resolvedMerchant}`,
        {tone: 'success'}
      );
      if (!editing && keepOpenAfterSave) {
        setAmount('');
        setMerchant('');
        setNote('');
        setTagsRaw('');
        setTransferFee('');
        setExpenseFee('');
        setShowExpenseFee(false);
        setReceivedAmount('');
        setError('');
      } else {
        onClose();
      }
    } catch {
      setError('Could not save transaction. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || isReadOnlyMemberTx) return;
    const deleted = {...editing};
    setSaving(true);
    try {
      await deleteTransaction(editing);
      onClose();
      showToast(`Deleted "${deleted.merchant}"`, {
        tone: 'danger',
        durationMs: 5200,
        actionLabel: 'Undo',
        onAction: async () => {
          await saveTransaction({
            type: deleted.type,
            amount: deleted.amount,
            currency: deleted.currency ?? currency,
            categoryId: deleted.categoryId,
            categoryName: deleted.categoryName,
            merchant: deleted.merchant,
            note: deleted.note,
            date: deleted.date,
            accountId: deleted.accountId,
            accountName: deleted.accountName,
            toAccountId: deleted.toAccountId,
            toAccountName: deleted.toAccountName,
            toAmount: deleted.toAmount,
            toCurrency: deleted.toCurrency,
            transferFee: deleted.transferFee,
            fee: deleted.fee,
            isReconciliation: deleted.isReconciliation,
            tags: deleted.tags,
            scope: deleted.scope ?? 'mine',
          });
          showToast('Transaction restored', {tone: 'success'});
        },
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Transaction' : 'Log Transaction'}
      subtitle={
        isReadOnlyMemberTx
          ? `Logged by ${editing?.loggedByName || 'Member'} · View only`
          : 'Synced instantly and updates linked account balances'
      }
      footer={
        !isReadOnlyMemberTx ? (
          <div className="space-y-2.5">
            {!editing && (
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  role="switch"
                  aria-checked={keepOpenAfterSave}
                  onClick={() => {
                    triggerHaptic('selection');
                    setKeepOpenAfterSave((v) => !v);
                  }}
                  className="inline-flex items-center gap-2 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] transition"
                >
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors duration-150 ${
                      keepOpenAfterSave ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#312D46]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 rounded-full bg-white dark:bg-[#141224] transition-transform duration-150 ${
                        keepOpenAfterSave ? 'translate-x-3' : 'translate-x-0'
                      }`}
                    />
                  </span>
                  <span>Save &amp; add another</span>
                </button>
              </div>
            )}
            <div className="flex items-center gap-3">
              {editing && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#F0D3D7] dark:border-[#4D242C] px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FDECEF] dark:hover:bg-[#351820] active:scale-[0.98] transition"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              )}
              <button
                type="submit"
                form="transaction-sheet-form"
                disabled={saving}
                className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-semibold disabled:opacity-60 active:scale-[0.99] transition"
              >
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Transaction'}
              </button>
            </div>
          </div>
        ) : undefined
      }
    >
      <form id="transaction-sheet-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="surface-recessed grid grid-cols-3 gap-1.5 rounded-2xl p-1">
          {(['expense', 'income', 'transfer'] as const).map((option) => (
            <button
              key={option}
              type="button"
              disabled={isReadOnlyMemberTx || Boolean(editing && editing.type !== option)}
              onClick={() => {
                triggerHaptic('selection');
                setType(option);
                if (
                  option === 'expense' &&
                  !expenseCategories.some((c) => c.id === categoryId)
                ) {
                  setCategoryId(expenseCategories[0]?.id ?? 'general');
                }
              }}
              className={`relative min-h-[42px] rounded-xl text-sm font-medium transition-colors duration-150 ${
                type === option
                  ? 'bg-white dark:bg-[#262338] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] disabled:opacity-40'
              }`}
            >
              <span className="relative z-10">
                {option === 'expense' ? 'Expense' : option === 'income' ? 'Income' : 'Transfer'}
              </span>
            </button>
          ))}
        </div>

        {togetherSpace && !editing && (
          <div className="surface-recessed grid grid-cols-2 gap-1.5 rounded-2xl p-1">
            {(['mine', 'together'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  triggerHaptic('selection');
                  setScope(opt);
                }}
                className={`relative min-h-[38px] rounded-xl text-xs font-medium truncate px-2 transition-colors duration-150 ${
                  scope === opt
                    ? 'bg-white dark:bg-[#262338] shadow-xs text-brand-ink'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                <span className="relative z-10">
                  {opt === 'mine' ? 'Mine (Private)' : `${togetherSpace.name} (Shared)`}
                </span>
              </button>
            ))}
          </div>
        )}

        {editing?.isReconciliation && (
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#E6E6FA]/70 dark:bg-[#21203B] border border-brand-ink/20 px-3.5 py-2.5">
            <Scale className="h-4 w-4 shrink-0 text-brand-ink mt-0.5" />
            <p className="text-xs text-[#3B2A85] dark:text-[#D5C9FF]">
              Balance reconciliation adjustment — excluded from monthly spending, income, and budgets. Deleting it reverses this adjustment on the account.
            </p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                {type === 'transfer' ? 'Amount Sent' : 'Amount'}
              </label>
              {hasMathOperator(amount) && evaluatedAmount > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setAmount(
                      Number.isInteger(evaluatedAmount)
                        ? String(evaluatedAmount)
                        : evaluatedAmount.toFixed(2)
                    )
                  }
                  title="Apply calculated total"
                  className="rounded-md bg-[#E6E6FA]/80 dark:bg-[#21203B] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-brand-ink"
                >
                  = {formatCurrency(evaluatedAmount, txCurrency)}
                </button>
              ) : (
                <span className="text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                  Math: + − × ÷
                </span>
              )}
            </div>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 tabular-nums text-lg text-[#738291] dark:text-[#6E7E8F]">
                {currencySymbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                required
                disabled={isReadOnlyMemberTx}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === '=' && hasMathOperator(amount) && evaluatedAmount > 0) {
                    e.preventDefault();
                    setAmount(
                      Number.isInteger(evaluatedAmount)
                        ? String(evaluatedAmount)
                        : evaluatedAmount.toFixed(2)
                    );
                  }
                }}
                placeholder="0.00"
                className="w-full min-h-[54px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-12 pr-4 text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#94A3B3] dark:placeholder:text-[#4E5E6F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
            {hoursOfWorkLabel && (
              <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                <Clock className="h-3 w-3 text-brand-ink" />
                <span>≈ {hoursOfWorkLabel}</span>
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Currency
            </label>
            <SelectDropdown
              disabled={isReadOnlyMemberTx}
              value={txCurrency}
              onChange={(val) => setTxCurrency(val as CurrencyCode)}
              options={currencyOptions}
              align="right"
              menuMinWidth={240}
              ariaLabel="Currency"
              searchPlaceholder="Search currency…"
              className="min-h-[54px] tabular-nums"
            />
          </div>
        </div>

        {type === 'expense' && !editing?.isReconciliation && (
          <div className="space-y-2">
            {!showExpenseFee && parsedExpenseFee === 0 ? (
              <button
                type="button"
                disabled={isReadOnlyMemberTx}
                onClick={() => {
                  triggerHaptic('selection');
                  setShowExpenseFee(true);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-brand-ink hover:border-brand-ink/50 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add fee (ATM / platform / FX markup)</span>
              </button>
            ) : (
              <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="tx-expense-fee"
                    className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                  >
                    Fee ({txCurrency} · tracked separately)
                  </label>
                  {!isReadOnlyMemberTx && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpenseFee('');
                        setShowExpenseFee(false);
                      }}
                      className="text-[11px] font-medium text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
                    >
                      Remove fee
                    </button>
                  )}
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#738291] dark:text-[#6E7E8F]">
                    {currencySymbol}
                  </span>
                  <input
                    id="tx-expense-fee"
                    type="text"
                    inputMode="decimal"
                    disabled={isReadOnlyMemberTx}
                    value={expenseFee}
                    onChange={(e) => setExpenseFee(e.target.value)}
                    placeholder="0.00 (ATM, Instapay, platform or FX fee)"
                    className="w-full min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] pl-9 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                  />
                </div>
                {evaluatedAmount > 0 && parsedExpenseFee > 0 && (
                  <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#8E9EAE]">
                    Total deducted from account:{' '}
                    <span className="font-semibold text-[#111820] dark:text-[#F1F5F9]">
                      {formatCurrency(evaluatedAmount + parsedExpenseFee, txCurrency)}
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {type === 'transfer' ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  From Account
                </label>
                <SelectDropdown
                  disabled={isReadOnlyMemberTx}
                  value={accountId}
                  onChange={setAccountId}
                  groups={fromAccountGroups}
                  placeholder="Select source account"
                  ariaLabel="From Account"
                  searchable
                  searchPlaceholder="Search accounts or cards…"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  To Account
                </label>
                <SelectDropdown
                  disabled={isReadOnlyMemberTx}
                  value={toAccountId}
                  onChange={setToAccountId}
                  groups={toAccountGroups}
                  placeholder="Select destination account"
                  ariaLabel="To Account"
                  searchable
                  searchPlaceholder="Search accounts or cards…"
                />
              </div>
            </div>

            {toAccount && txCurrency !== toAccount.currency && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                    Received in {toAccount.currency} (optional)
                  </label>
                  <span className="tabular-nums text-xs text-[#738291] dark:text-[#6E7E8F]">
                    Auto: {formatCurrency(autoConvertedToAmount, toAccount.currency)}
                  </span>
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  disabled={isReadOnlyMemberTx}
                  value={receivedAmount}
                  onChange={(e) => setReceivedAmount(e.target.value)}
                  placeholder={String(autoConvertedToAmount || '')}
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Transfer Fee (optional)
                </label>
                {!isReadOnlyMemberTx && (
                  <div className="flex items-center gap-1">
                    {(['0', '15', '25'] as const).map((presetFee) => {
                      const active =
                        (presetFee === '0' && !transferFee) || transferFee === presetFee;
                      return (
                        <button
                          key={presetFee}
                          type="button"
                          onClick={() => {
                            triggerHaptic('selection');
                            setTransferFee(presetFee === '0' ? '' : presetFee);
                          }}
                          className={`min-h-[24px] rounded-lg px-2 text-[11px] tabular-nums font-medium transition ${
                            active
                              ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                              : 'bg-[#F8F7FC] dark:bg-[#0F0D18] text-[#738291] dark:text-[#8E9EAE] border border-[#E2E0EC] dark:border-[#262338]'
                          }`}
                        >
                          {currencySymbol}
                          {presetFee}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#738291] dark:text-[#6E7E8F]">
                  {currencySymbol}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  disabled={isReadOnlyMemberTx}
                  value={transferFee}
                  onChange={(e) => setTransferFee(e.target.value)}
                  placeholder="0.00 (InstaPay / PESONet / ATM fee)"
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-10 pr-4 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3.5 space-y-2">
              <div className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    Not an expense
                  </p>
                  <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
                    Transfers move money between accounts and stay out of expense reports.
                  </p>
                </div>
              </div>
              {evaluatedAmount > 0 && (
                <div className="pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06] space-y-1 text-xs tabular-nums">
                  <div className="flex items-center justify-between text-[#4E5D6C] dark:text-[#9AA8B6]">
                    <span>Amount sent</span>
                    <span>{formatCurrency(evaluatedAmount, txCurrency)}</span>
                  </div>
                  {parsedTransferFee > 0 && (
                    <div className="flex items-center justify-between text-[#4E5D6C] dark:text-[#9AA8B6]">
                      <span>Transfer fee</span>
                      <span>{formatCurrency(parsedTransferFee, txCurrency)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    <span className="truncate pr-2">
                      Total deducted{fromAccount ? ` (${fromAccount.name})` : ''}
                    </span>
                    <span>{formatCurrency(evaluatedAmount + parsedTransferFee, txCurrency)}</span>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Transfer Label (optional)
              </label>
              <input
                type="text"
                maxLength={LIMITS.MERCHANT_MAX}
                disabled={isReadOnlyMemberTx}
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={
                  fromAccount && toAccount
                    ? `Transfer ${fromAccount.name} → ${toAccount.name}`
                    : 'e.g. ATM Withdrawal, Top up GCash'
                }
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                {type === 'income' ? 'Income Source' : 'Merchant or Description'}
              </label>
              <input
                type="text"
                maxLength={LIMITS.MERCHANT_MAX}
                required
                disabled={isReadOnlyMemberTx}
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={type === 'income' ? 'e.g. Payroll 15th, Client Invoice' : 'e.g. Landers, Meralco, Grab'}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>

            {type === 'expense' && visibleExpenseTileCategories.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Category
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {visibleExpenseTileCategories.map((cat) => {
                    const active = categoryId === cat.id;
                    const meta = CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.sage;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={isReadOnlyMemberTx}
                        onClick={() => {
                          triggerHaptic('selection');
                          setCategoryId(cat.id);
                        }}
                        className={`flex items-center gap-2 min-w-0 rounded-2xl border px-2.5 py-2 text-left transition active:scale-[0.98] disabled:opacity-60 ${
                          active
                            ? 'border-brand-ink bg-[#E6E6FA]/65 dark:bg-[#21203B] ring-1 ring-brand-ink/30'
                            : 'border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] hover:border-[#C5C0DA] dark:hover:border-[#3A3554]'
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${meta.bg} ${meta.text}`}
                        >
                          <CategoryIcon icon={cat.icon} className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                          {cat.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              className={`grid grid-cols-1 gap-3.5 ${
                type === 'income' || expenseCategories.length > 9 || visibleExpenseTileCategories.length === 0
                  ? 'sm:grid-cols-2'
                  : ''
              }`}
            >
              {type === 'income' ? (
                <div>
                  <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                    Income Label
                  </label>
                  <input
                    type="text"
                    maxLength={LIMITS.CATEGORY_NAME_MAX}
                    disabled={isReadOnlyMemberTx}
                    value={incomeSource}
                    onChange={(e) => setIncomeSource(e.target.value)}
                    placeholder="Salary & Income"
                    className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                  />
                </div>
              ) : (
                (expenseCategories.length > 9 || visibleExpenseTileCategories.length === 0) && (
                  <div>
                    <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                      {expenseCategories.length > 9 ? 'All Categories' : 'Category'}
                    </label>
                    <SelectDropdown
                      disabled={isReadOnlyMemberTx}
                      value={categoryId}
                      onChange={setCategoryId}
                      options={categoryOptions}
                      ariaLabel="Category"
                      searchPlaceholder="Search categories…"
                    />
                  </div>
                )
              )}

              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  Account / Card
                </label>
                <SelectDropdown
                  disabled={isReadOnlyMemberTx}
                  value={accountId}
                  onChange={setAccountId}
                  groups={linkedAccountGroups}
                  placeholder="No linked account"
                  ariaLabel="Account or Card"
                  searchable
                  searchPlaceholder="Search accounts or cards…"
                />
              </div>
            </div>
          </>
        )}

        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Date
              </label>
              <DatePicker
                disabled={isReadOnlyMemberTx}
                value={date}
                onChange={setDate}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Tags (optional)
              </label>
              <input
                type="text"
                disabled={isReadOnlyMemberTx}
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="#date #food #bills"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 tabular-nums text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>

          {!isReadOnlyMemberTx && recentTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F] mr-0.5">
                Recent tags:
              </span>
              {recentTags.map((tag) => {
                const active = activeTagsList.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleTagChip(tag)}
                    className={`min-h-[26px] rounded-lg px-2 text-[11px] font-medium transition ${
                      active
                        ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink ring-1 ring-brand-ink/30'
                        : 'bg-[#F8F7FC] dark:bg-[#0F0D18] border border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:border-brand-ink/50'
                    }`}
                  >
                    #{tag}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {!isReadOnlyMemberTx && type !== 'transfer' && (
          <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] overflow-hidden">
            <button
              type="button"
              role="switch"
              aria-checked={isRecurring}
              onClick={() => {
                triggerHaptic('selection');
                setIsRecurring((v) => !v);
              }}
              className="no-press w-full min-h-[46px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left active:bg-[#F1F0F6] dark:active:bg-[#1C192B] transition-colors"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Repeat className="h-3.5 w-3.5 shrink-0 text-brand-ink" />
                <div className="min-w-0">
                  <span className="block text-xs font-medium text-[#111820] dark:text-[#F1F5F9]">
                    {editing
                      ? matchingRecurring
                        ? 'Add another recurring schedule'
                        : 'Make this transaction recurring'
                      : 'Also create recurring schedule'}
                  </span>
                  {editing && matchingRecurring && !isRecurring && (
                    <span className="block text-[11px] text-[#738291] dark:text-[#6E7E8F] truncate">
                      Already scheduled {RECURRING_CADENCE_META[matchingRecurring.cadence].shortLabel.toLowerCase()} · next due{' '}
                      {formatShortDate(matchingRecurring.nextDueDate)}
                    </span>
                  )}
                </div>
              </div>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-6 w-10 shrink-0 items-center justify-start rounded-full p-1 transition-colors duration-200 ${
                  isRecurring
                    ? 'bg-brand-track'
                    : 'bg-[#D2CFE0] dark:bg-[#312D46]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white dark:bg-[#141224] shadow-xs transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] ${
                    isRecurring ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
            {isRecurring && (
              <div className="animate-origin-top px-3.5 pb-3 pt-2.5 border-t border-[#111820]/[0.06] dark:border-white/[0.06] space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6]">Cadence</span>
                  <SelectDropdown
                    variant="compact"
                    value={cadence}
                    onChange={(val) => setCadence(val as RecurringCadence)}
                    options={cadenceOptions}
                    align="right"
                    menuMinWidth={185}
                    ariaLabel="Recurring cadence"
                    className="bg-white dark:bg-[#14121F] min-w-[140px]"
                  />
                </div>
                <p className="text-[11px] leading-relaxed text-[#738291] dark:text-[#8E9EAE]">
                  Logged for{' '}
                  <span className="font-medium text-[#111820] dark:text-[#F1F5F9]">
                    {formatLongDate(date)}
                  </span>
                  . Next recurring entry will appear on{' '}
                  <span className="tabular-nums font-medium text-[#111820] dark:text-[#F1F5F9]">
                    {formatLongDate(previewNextDueDate)}
                  </span>
                  .
                </p>
              </div>
            )}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Note (optional)
          </label>
          <input
            type="text"
            maxLength={LIMITS.NOTE_MAX}
            disabled={isReadOnlyMemberTx}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add context or memo"
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-[#FDECEF] dark:bg-[#351820] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}
      </form>
    </SheetModal>
  );
};
