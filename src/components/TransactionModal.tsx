import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Clock,
  Copy,
  Edit3,
  Gift,
  Plus,
  Repeat,
  Scale,
  Search,
  ShieldCheck,
  Trash2,
} from './icons';
import {MoneyText} from './MoneyText';
import {Tooltip} from './Tooltip';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {
  computeMerchantHistory,
  formatHoursOfWork,
  resolveEffectiveHourlyRate,
} from '../lib/financeMetrics';
import {
  advanceDateByCadence,
  formatCurrency,
  formatLongDate,
  formatShortDate,
  formatTimeLabel,
  getCurrentTimeHHMM,
  getTodayISO,
} from '../lib/format';
import {convertAmount, getPairRate} from '../lib/fx';
import {
  buildHistoricalFxSnapshot,
  isBalanceAdjustmentTransaction,
  resolveTransactionBaseAmount,
  type FxRateSource,
} from '../lib/ledgerEngine';
import {roundMoney} from '../lib/moneyMath';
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
  buildCurrencyOptions,
  buildGroupedCategorySelectGroups,
} from '../lib/selectOptions';
import {AccountLogo} from './AccountLogo';
import {CategoryIcon} from './CategoryIcon';
import {DatePicker} from './DatePicker';
import {MerchantLogo, hasMerchantLogo} from './MerchantLogo';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';
import {SpaceDropdown} from './SpaceDropdown';

interface TransactionModalProps {
  open: boolean;
  editing?: Transaction | null;
  defaultMonthKey?: string;
  defaultScope?: 'mine' | 'together';
  defaultType?: TransactionType;
  defaultToAccountId?: string;
  defaultAmount?: number;
  defaultCurrency?: CurrencyCode;
  onFilterByMerchant?: (merchant: string) => void;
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
  onFilterByMerchant,
  onClose,
}) => {
  const {
    user,
    profile,
    accounts,
    creditCards,
    categories,
    categoryGroups,
    transactions,
    recurringItems,
    currency,
    privacyMode,
    fxRates,
    spaces,
    togetherSpace,
    convertToBase,
    saveTransaction,
    deleteTransaction,
    restoreTransaction,
    saveCategory,
  } = useFinance();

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
  const [fxRateInput, setFxRateInput] = useState('');
  const [fxBaseBilledInput, setFxBaseBilledInput] = useState('');
  const [fxOverrideSource, setFxOverrideSource] = useState<FxRateSource>('live');
  const [expenseFee, setExpenseFee] = useState('');
  const [showExpenseFee, setShowExpenseFee] = useState(false);
  const [cashbackRaw, setCashbackRaw] = useState('');
  const [cashbackAccountId, setCashbackAccountId] = useState('');
  const [showCashback, setShowCashback] = useState(false);
  const [showQuickNewCat, setShowQuickNewCat] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [quickCatGroupId, setQuickCatGroupId] = useState('');
  const [creatingQuickCat, setCreatingQuickCat] = useState(false);
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [tagsRaw, setTagsRaw] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [time, setTime] = useState(() => getCurrentTimeHHMM());
  const [note, setNote] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [cadence, setCadence] = useState<RecurringCadence>('monthly');
  const [keepOpenAfterSave, setKeepOpenAfterSave] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [sheetTab, setSheetTab] = useState<'details' | 'edit'>('details');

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

  const parsedCashback = useMemo(() => {
    if (type !== 'expense') return 0;
    const trimmed = cashbackRaw.trim();
    if (!trimmed) return 0;
    if (trimmed.endsWith('%') && evaluatedAmount > 0) {
      const pct = parseFloat(trimmed.slice(0, -1));
      if (!Number.isFinite(pct) || pct <= 0) return 0;
      return Math.min(LIMITS.AMOUNT_MAX, Math.round(((evaluatedAmount * Math.min(100, pct)) / 100) * 100) / 100);
    }
    const n = evaluateAmountExpression(trimmed) ?? parseFloat(trimmed);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.min(LIMITS.AMOUNT_MAX, Math.round(n * 100) / 100);
  }, [type, cashbackRaw, evaluatedAmount]);

  const expenseCategories = useMemo(
    () => prioritizeExpenseCategories(categories, profile?.pinnedCategoryIds),
    [categories, profile?.pinnedCategoryIds]
  );

  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);
  const categorySelectGroups = useMemo(
    () =>
      buildGroupedCategorySelectGroups(expenseCategories, categoryGroups, {
        includeFallbackGeneral: true,
        categoryTypeFilter: 'expense',
      }),
    [expenseCategories, categoryGroups]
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
  const selectableActiveAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          !a.archived ||
          (editing && (a.id === editing.accountId || a.id === editing.toAccountId))
      ),
    [accounts, editing]
  );

  const fromAccountGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts: selectableActiveAccounts,
        creditCards,
        togetherSpaceName: togetherSpace?.name,
        emptyOptionLabel: 'Select source account',
      }),
    [selectableActiveAccounts, creditCards, togetherSpace?.name]
  );
  const toAccountGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts: selectableActiveAccounts,
        creditCards,
        togetherSpaceName: togetherSpace?.name,
        excludeId: accountId,
        emptyOptionLabel: 'Select destination account',
      }),
    [selectableActiveAccounts, creditCards, togetherSpace?.name, accountId]
  );
  const linkedAccountGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts: selectableActiveAccounts,
        creditCards,
        togetherSpaceName: togetherSpace?.name,
        emptyOptionLabel: 'No linked account',
      }),
    [selectableActiveAccounts, creditCards, togetherSpace?.name]
  );

  const allSelectableAccounts = useMemo(
    () => [
      ...selectableActiveAccounts.map((a) => ({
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
    [selectableActiveAccounts, creditCards]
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
    setSheetTab(editing ? 'details' : 'edit');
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
      if (
        (editing.currency ?? currency) !== currency &&
        typeof editing.baseAmountSnapshot === 'number' &&
        editing.baseAmountSnapshot > 0
      ) {
        setFxBaseBilledInput(String(editing.baseAmountSnapshot));
        setFxRateInput(editing.fxRateAtTx ? String(editing.fxRateAtTx) : '');
        setFxOverrideSource(editing.fxRateSource ?? 'implied');
      } else {
        setFxRateInput('');
        setFxBaseBilledInput('');
        setFxOverrideSource('live');
      }
      const hasFee = Boolean(editing.fee && editing.fee > 0);
      setExpenseFee(hasFee ? String(editing.fee) : '');
      setShowExpenseFee(hasFee);
      const hasCb = Boolean(editing.cashback && editing.cashback > 0);
      setCashbackRaw(hasCb ? String(editing.cashback) : '');
      setCashbackAccountId(editing.cashbackAccountId ?? editing.accountId ?? '');
      setShowCashback(hasCb);
      setShowQuickNewCat(false);
      setQuickCatName('');
      setScope(editing.scope ?? 'mine');
      setTagsRaw((editing.tags ?? []).map((t) => `#${t}`).join(' '));
      setDate(editing.date);
      setTime(editing.time || getCurrentTimeHHMM());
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
      setFxRateInput('');
      setFxBaseBilledInput('');
      setFxOverrideSource('live');
      setExpenseFee('');
      setShowExpenseFee(false);
      setCashbackRaw('');
      setCashbackAccountId('');
      setShowCashback(false);
      setShowQuickNewCat(false);
      setQuickCatName('');
      setScope(defaultScope === 'together' && togetherSpace ? 'together' : 'mine');
      setTagsRaw('');
      const today = getTodayISO();
      setDate(
        defaultMonthKey && !today.startsWith(defaultMonthKey)
          ? `${defaultMonthKey}-15`
          : today
      );
      setTime(getCurrentTimeHHMM());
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

  const isForeignTx = txCurrency !== currency;
  const liveFxRate = useMemo(() => {
    if (!isForeignTx) return 1;
    const r = getPairRate(txCurrency, currency, fxRates);
    return Number.isFinite(r) && r > 0 ? Math.round(r * 1_000_000) / 1_000_000 : 1;
  }, [isForeignTx, txCurrency, currency, fxRates]);

  const resolvedFxSnapshot = useMemo(() => {
    if (!isForeignTx || evaluatedAmount <= 0) return null;
    const manualBase = parseFloat(fxBaseBilledInput);
    const manualRate = parseFloat(fxRateInput);
    if (fxOverrideSource === 'implied' && Number.isFinite(manualBase) && manualBase > 0) {
      return buildHistoricalFxSnapshot({
        amount: evaluatedAmount,
        txCurrency,
        baseCurrency: currency,
        fxRates,
        manualBaseAmount: manualBase,
        fxRateSource: 'implied',
      });
    }
    if (fxOverrideSource === 'manual' && Number.isFinite(manualRate) && manualRate > 0) {
      return buildHistoricalFxSnapshot({
        amount: evaluatedAmount,
        txCurrency,
        baseCurrency: currency,
        fxRates,
        manualFxRate: manualRate,
        fxRateSource: 'manual',
      });
    }
    return buildHistoricalFxSnapshot({
      amount: evaluatedAmount,
      txCurrency,
      baseCurrency: currency,
      fxRates,
      fxRateSource: 'live',
    });
  }, [
    isForeignTx,
    evaluatedAmount,
    txCurrency,
    currency,
    fxRates,
    fxRateInput,
    fxBaseBilledInput,
    fxOverrideSource,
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

      const cbTargetAcc =
        parsedCashback > 0
          ? accounts.find((a) => a.id === (cashbackAccountId || fromAccount?.id)) ?? accounts[0]
          : undefined;

      const savedTx = await saveTransaction(
        {
          type,
          amount: numericAmount,
          currency: txCurrency,
          ...(resolvedFxSnapshot
            ? {
                fxRateAtTx: resolvedFxSnapshot.fxRateAtTx,
                baseCurrencyAtTx: resolvedFxSnapshot.baseCurrencyAtTx,
                baseAmountSnapshot: resolvedFxSnapshot.baseAmountSnapshot,
                fxRateSource: resolvedFxSnapshot.fxRateSource,
              }
            : {}),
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
          time: time || getCurrentTimeHHMM(),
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
          cashback:
            type === 'expense' && !editing?.isReconciliation && parsedCashback > 0
              ? parsedCashback
              : undefined,
          cashbackAccountId:
            type === 'expense' && parsedCashback > 0 ? cbTargetAcc?.id : undefined,
          cashbackAccountName:
            type === 'expense' && parsedCashback > 0 ? cbTargetAcc?.name : undefined,
          isReconciliation: editing?.isReconciliation,
          isBalanceAdjustment: editing?.isBalanceAdjustment,
          tags: parsedTags,
          scope: editing ? editing.scope ?? 'mine' : scope,
          recurringCadence: type !== 'transfer' && isRecurring ? cadence : undefined,
        },
        editing?.id,
        editing?.scope
      );
      triggerHaptic('success');
      toast.success(
        editing
          ? type !== 'transfer' && isRecurring
            ? `Updated ${resolvedMerchant} & added ${RECURRING_CADENCE_META[cadence].shortLabel.toLowerCase()} recurring schedule`
            : `Updated ${resolvedMerchant}`
          : type === 'transfer'
            ? `Transfer recorded · ${formatCurrency(numericAmount, txCurrency)}`
            : `Logged ${formatCurrency(numericAmount, txCurrency)} · ${resolvedMerchant}`,
        {
          duration: 5000,
          ...(!editing && savedTx
            ? {
                action: {
                  label: 'Undo',
                  onClick: () => {
                    void deleteTransaction(savedTx).then(() => {
                      toast(`Undid ${savedTx.merchant}`);
                    });
                  },
                },
              }
            : {}),
        }
      );
      if (!editing && keepOpenAfterSave) {
        setAmount('');
        setMerchant('');
        setNote('');
        setTagsRaw('');
        setTransferFee('');
        setExpenseFee('');
        setShowExpenseFee(false);
        setCashbackRaw('');
        setShowCashback(false);
        setReceivedAmount('');
        setTime(getCurrentTimeHHMM());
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
      triggerHaptic('warning');
      toast(`Deleted "${deleted.merchant}"`, {
        duration: 7000,
        action: {
          label: 'Undo',
          onClick: () => {
            void restoreTransaction(deleted).then(() => {
              triggerHaptic('success');
              toast.success('Transaction restored');
            });
          },
        },
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!editing || saving) return;
    triggerHaptic('selection');
    setSaving(true);
    try {
      const duplicated = await saveTransaction({
        type: editing.type,
        amount: editing.amount,
        currency: editing.currency ?? currency,
        categoryId: editing.categoryId,
        categoryName: editing.categoryName,
        merchant: editing.merchant,
        note: editing.note,
        date: getTodayISO(),
        time: getCurrentTimeHHMM(),
        accountId: editing.accountId,
        accountName: editing.accountName,
        toAccountId: editing.toAccountId,
        toAccountName: editing.toAccountName,
        toAmount: editing.toAmount,
        toCurrency: editing.toCurrency,
        transferFee: editing.transferFee,
        fee: editing.fee,
        cashback: editing.cashback,
        cashbackAccountId: editing.cashbackAccountId,
        cashbackAccountName: editing.cashbackAccountName,
        tags: editing.tags,
        scope: editing.scope ?? 'mine',
      });
      onClose();
      triggerHaptic('success');
      toast.success('Transaction duplicated for today', {
        duration: 5000,
        ...(duplicated
          ? {
              action: {
                label: 'Undo',
                onClick: () => {
                  void deleteTransaction(duplicated).then(() => {
                    toast('Removed duplicate');
                  });
                },
              },
            }
          : {}),
      });
    } finally {
      setSaving(false);
    }
  };

  const isDetailsMode = Boolean(editing && (sheetTab === 'details' || isReadOnlyMemberTx));
  const detailCategory = editing ? categories.find((c) => c.id === editing.categoryId) : null;
  const detailCatMeta = detailCategory
    ? CATEGORY_COLOR_META[detailCategory.color] ?? CATEGORY_COLOR_META.sage
    : CATEGORY_COLOR_META.sage;
  const detailCurrency = editing?.currency ?? currency;
  const merchantHistory = useMemo(() => {
    if (!editing || editing.type === 'transfer' || editing.isReconciliation) return null;
    const trimmed = (editing.merchant || '').trim();
    if (!trimmed) return null;
    const yearPrefix = getTodayISO().slice(0, 4);
    return computeMerchantHistory(transactions, trimmed, convertToBase, currency, yearPrefix);
  }, [editing, transactions, convertToBase, currency]);

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      desktopLayout="drawer"
      maxWidthClass="sm:max-w-[468px]"
      title={
        editing
          ? isDetailsMode
            ? 'Transaction Details'
            : 'Edit Transaction'
          : 'Log Transaction'
      }
      subtitle={
        isReadOnlyMemberTx
          ? `Logged by ${editing?.loggedByName || 'Member'} · View only`
          : isDetailsMode
            ? undefined
            : 'Synced instantly and updates linked account balances'
      }
      footer={
        !isReadOnlyMemberTx ? (
          isDetailsMode && editing ? (
            <div className="flex items-center gap-2.5">
              <Tooltip label="Delete transaction">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  aria-label="Delete transaction"
                  className="inline-flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-2xl border border-[#F0D3D7] dark:border-[#4D242C] text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FDECEF] dark:hover:bg-[#351820]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </Tooltip>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDuplicate()}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F1F0F6] dark:hover:bg-[#1C1C21]"
              >
                <Copy className="h-4 w-4" />
                <span>Duplicate</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  triggerHaptic('selection');
                  setSheetTab('edit');
                }}
                className="btn-primary flex-1 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-semibold"
              >
                <Edit3 className="h-4 w-4" />
                <span>Edit</span>
              </button>
            </div>
          ) : (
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
                        keepOpenAfterSave ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#2A2A30]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3 w-3 rounded-full bg-white dark:bg-[#141224] transition-transform duration-150 ease-[var(--ease-out)] ${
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
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#F0D3D7] dark:border-[#4D242C] px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FDECEF] dark:hover:bg-[#351820]"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </button>
                )}
                <button
                  type="submit"
                  form="transaction-sheet-form"
                  disabled={saving}
                  className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-semibold"
                >
                  {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Transaction'}
                </button>
              </div>
            </div>
          )
        ) : undefined
      }
    >
      {/* Details / Edit Tab Bar when inspecting an owned existing transaction */}
      {editing && !isReadOnlyMemberTx && (
        <div
          role="tablist"
          aria-label="Transaction view mode"
          className="surface-recessed grid grid-cols-2 gap-1 rounded-2xl p-1 mb-4"
        >
          {(
            [
              {key: 'details', label: 'Details'},
              {key: 'edit', label: 'Edit'},
            ] as const
          ).map((tab) => {
            const active = sheetTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic('selection');
                  setSheetTab(tab.key);
                }}
                className={`min-h-[36px] rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white dark:bg-[#242429] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {isDetailsMode && editing ? (
        <div className="space-y-3.5">
          {/* Hero Summary Card */}
          <div className="rounded-3xl border border-[#15102A]/[0.06] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0E0E11] px-5 py-5 text-center">
            <div className="flex justify-center">
              {editing.type !== 'transfer' && !editing.isReconciliation && hasMerchantLogo(editing.merchant) ? (
                <MerchantLogo
                  name={editing.merchant}
                  color={detailCategory?.color ?? 'slate'}
                  size="md"
                  className="h-12 w-12 rounded-2xl"
                  fallbackIcon={detailCategory?.icon ?? 'layers'}
                />
              ) : (
                <span
                  className={`icon-squircle flex h-12 w-12 items-center justify-center rounded-2xl ${
                    editing.type === 'transfer'
                      ? 'bg-[#EAF1FA] dark:bg-[#17263A] text-[#2563A8] dark:text-[#75B4F8]'
                      : editing.type === 'income'
                        ? 'bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                        : `${detailCatMeta.bg} ${detailCatMeta.text}`
                  }`}
                >
                  {editing.type === 'transfer' ? (
                    <ArrowLeftRight className="h-5 w-5" />
                  ) : (
                    <CategoryIcon icon={detailCategory?.icon ?? 'layers'} className="h-5 w-5" />
                  )}
                </span>
              )}
            </div>
            <p className="mt-2.5 text-base font-semibold text-[#1E1D26] dark:text-[#F2F1FA] break-words">
              {editing.merchant || editing.categoryName || 'Transaction'}
            </p>
            <p
              className={`mt-1 money-hero text-2xl sm:text-3xl font-semibold tabular-nums tracking-[-0.025em] ${
                editing.type === 'income'
                  ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                  : editing.type === 'transfer'
                    ? 'text-[#6355D8] dark:text-[#C7BFFE]'
                    : 'text-[#1E1D26] dark:text-[#F2F1FA]'
              }`}
            >
              <MoneyText
                value={`${editing.type === 'expense' ? '−' : editing.type === 'income' ? '+' : ''}${formatCurrency(
                  editing.amount,
                  detailCurrency
                )}`}
              />
            </p>
            {detailCurrency !== currency && (
              <p className="mt-1 text-xs tabular-nums text-[#738291] dark:text-[#8E9EAE]">
                ≈{' '}
                {formatCurrency(
                  resolveTransactionBaseAmount(editing, currency, fxRates),
                  currency
                )}
                {editing.fxRateAtTx ? ` · Locked @ ${editing.fxRateAtTx}` : ''}
              </p>
            )}
          </div>

          {/* Structured Read-Only Details Card */}
          <div className="rounded-3xl border border-[#15102A]/[0.06] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0E0E11] divide-y divide-[#15102A]/[0.06] dark:divide-white/[0.06] px-4">
            <div className="py-3 flex items-center justify-between gap-3 text-sm">
              <span className="text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                Type
              </span>
              <span className="font-semibold capitalize text-[#111820] dark:text-[#F1F5F9]">
                {isBalanceAdjustmentTransaction(editing) ? 'Balance Adjustment' : editing.type}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-3 text-sm">
              <span className="text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                Date &amp; Time
              </span>
              <span className="font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                {formatLongDate(editing.date)}
                {formatTimeLabel(editing.time, editing.createdAt)
                  ? ` · ${formatTimeLabel(editing.time, editing.createdAt)}`
                  : ''}
              </span>
            </div>

            <div className="py-3 flex items-center justify-between gap-3 text-sm">
              <span className="text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                Account
              </span>
              {(() => {
                const matchedAcc = accounts.find((a) => a.id === editing.accountId);
                const matchedCard = !matchedAcc ? creditCards.find((c) => c.id === editing.accountId) : undefined;
                const displayAccName =
                  editing.type === 'transfer'
                    ? `${editing.accountName || fromAccount?.name || 'Source'} → ${
                        editing.toAccountName || toAccount?.name || 'Destination'
                      }`
                    : editing.accountName || fromAccount?.name || 'Unlinked';
                return (
                  <span className="inline-flex items-center gap-2 font-semibold text-right text-[#111820] dark:text-[#F1F5F9] max-w-[68%]">
                    {(matchedAcc || matchedCard) && (
                      <AccountLogo
                        name={matchedAcc?.name ?? matchedCard?.name ?? displayAccName}
                        institution={matchedAcc?.institution ?? matchedCard?.issuer ?? ''}
                        preset={matchedAcc?.preset}
                        accountType={matchedAcc?.accountType}
                        isCreditCard={Boolean(matchedCard)}
                        color={matchedAcc?.color ?? 'indigo'}
                        size="xs"
                      />
                    )}
                    <span className="truncate">{displayAccName}</span>
                  </span>
                );
              })()}
            </div>

            {editing.type !== 'transfer' && (
              <div className="py-3 flex items-center justify-between gap-3 text-sm">
                <span className="text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                  {editing.type === 'income' ? 'Source' : 'Category'}
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#111820] dark:text-[#F1F5F9] max-w-[68%]">
                  {detailCategory && (
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${detailCatMeta.bg} ${detailCatMeta.text}`}>
                      <CategoryIcon icon={detailCategory.icon} className="h-3 w-3" />
                    </span>
                  )}
                  <span className="truncate">
                    {editing.categoryName || detailCategory?.name || 'No category'}
                  </span>
                </span>
              </div>
            )}

            {((editing.fee && editing.fee > 0) || (editing.transferFee && editing.transferFee > 0)) && (
              <div className="py-3 flex items-center justify-between gap-3 text-sm">
                <span className="text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                  Fee
                </span>
                <span className="font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                  {formatCurrency(editing.fee || editing.transferFee || 0, detailCurrency)}
                </span>
              </div>
            )}

            {editing.type === 'expense' && editing.cashback && editing.cashback > 0 && (
              <div className="py-3 flex items-center justify-between gap-3 text-sm">
                <span className="text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                  Cashback
                </span>
                <span className="text-right">
                  <span className="block font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                    +{formatCurrency(editing.cashback, detailCurrency)}
                    {editing.cashbackAccountName ? ` → ${editing.cashbackAccountName}` : ''}
                  </span>
                  <span className="block text-[11px] tabular-nums text-[#738291] dark:text-[#8E9EAE]">
                    Net cost {formatCurrency(Math.max(0, editing.amount - editing.cashback), detailCurrency)}
                  </span>
                </span>
              </div>
            )}

            <div className="py-3 flex items-center justify-between gap-3 text-sm">
              <span className="text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                Space
              </span>
              <span className="font-semibold text-right text-[#111820] dark:text-[#F1F5F9]">
                {editing.scope === 'together' && togetherSpace
                  ? `${togetherSpace.name}${editing.loggedByName ? ` · ${editing.loggedByName}` : ''}`
                  : 'Personal (Just Me)'}
              </span>
            </div>

            {matchingRecurring && (
              <div className="py-3 flex items-center justify-between gap-3 text-sm">
                <span className="text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                  Recurring
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-brand-ink">
                  <Repeat className="h-3.5 w-3.5" />
                  <span>{RECURRING_CADENCE_META[matchingRecurring.cadence].label}</span>
                </span>
              </div>
            )}

            {editing.tags && editing.tags.length > 0 && (
              <div className="py-3 space-y-1.5">
                <span className="block text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                  Tags
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {editing.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-xl bg-[#E6E6FA]/80 dark:bg-[#21203B] px-2.5 py-1 text-xs font-medium text-brand-ink"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Notes section — always visible so user can read notes at a glance */}
            <div className="py-3 space-y-1">
              <span className="block text-xs font-medium uppercase tracking-wider text-[#738291] dark:text-[#8E9EAE]">
                Notes
              </span>
              {editing.note && editing.note.trim().length > 0 ? (
                <p className="text-sm leading-relaxed text-[#111820] dark:text-[#F1F5F9] whitespace-pre-wrap break-words">
                  {editing.note}
                </p>
              ) : (
                <p className="text-xs italic text-[#738291] dark:text-[#6E7E8F]">
                  No notes added
                </p>
              )}
            </div>
          </div>

          {/* Merchant History & 1-Tap Filter in Ledger */}
          {merchantHistory && merchantHistory.count > 0 && (
            <div className="rounded-2xl border border-brand-ink/15 bg-[#F4F1FD] dark:bg-[#1A1530] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-ink flex items-center gap-1">
                  <Search className="h-3 w-3 shrink-0" />
                  <span className="truncate">History · {merchantHistory.merchant}</span>
                </p>
                <p className="mt-0.5 text-xs sm:text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                  {merchantHistory.count} {merchantHistory.count === 1 ? 'entry' : 'entries'} ·{' '}
                  {formatCurrency(merchantHistory.totalBase, currency, {masked: privacyMode})} total
                </p>
                {merchantHistory.count > 1 && (
                  <p className="text-[11px] tabular-nums text-[#5A6978] dark:text-[#9D96B8]">
                    Avg {formatCurrency(merchantHistory.averageBase, currency, {masked: privacyMode})} per visit
                    {merchantHistory.ytdCount > 0 && merchantHistory.ytdCount < merchantHistory.count
                      ? ` · ${formatCurrency(merchantHistory.ytdBase, currency, {masked: privacyMode})} this year`
                      : ''}
                  </p>
                )}
              </div>
              {onFilterByMerchant && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    onFilterByMerchant(merchantHistory.merchant);
                    onClose();
                  }}
                  className="shrink-0 inline-flex min-h-[34px] items-center gap-1 rounded-xl bg-white dark:bg-[#27204A] border border-brand-ink/20 px-3 text-xs font-semibold text-brand-ink hover:opacity-90"
                >
                  <span>See all</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <form id="transaction-sheet-form" onSubmit={handleSubmit} className="space-y-4 pb-5">
        <div className="surface-recessed grid grid-cols-3 gap-1.5 rounded-2xl p-1">
          {(['expense', 'income', 'transfer'] as const).map((option) => (
            <button
              key={option}
              type="button"
              disabled={
                isReadOnlyMemberTx ||
                Boolean(editing && isBalanceAdjustmentTransaction(editing) && editing.type !== option)
              }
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
                  ? 'bg-white dark:bg-[#242429] shadow-xs text-[#111820] dark:text-[#F1F5F9]'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] disabled:opacity-40'
              }`}
            >
              <span className="relative z-10">
                {option === 'expense' ? 'Expense' : option === 'income' ? 'Income' : 'Transfer'}
              </span>
            </button>
          ))}
        </div>

        {!editing && (spaces.length > 0 || Boolean(togetherSpace)) && (
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Space
            </label>
            <SpaceDropdown
              mode="picker"
              value={scope}
              onChange={setScope}
              ariaLabel="Transaction space"
            />
          </div>
        )}

        {editing?.isReconciliation && (
          <div className="flex items-start gap-2.5 rounded-2xl bg-[#E6E6FA]/70 dark:bg-[#21203B] border border-brand-ink/20 px-3.5 py-2.5">
            <Scale className="h-4 w-4 shrink-0 text-brand-ink mt-0.5" />
            <p className="text-xs text-[#3B2A85] dark:text-[#D5C9FF]">
              Balance adjustment (excluded from monthly spending, income, and budgets). Deleting it reverses this adjustment on the account.
            </p>
          </div>
        )}

        <div className="grid grid-cols-[minmax(0,1fr)_118px] gap-2.5">
          <div className="min-w-0">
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
                className="w-full min-h-[54px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] pl-12 pr-4 text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#94A3B3] dark:placeholder:text-[#4E5E6F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
              onChange={(val) => {
                setTxCurrency(val as CurrencyCode);
                setFxRateInput('');
                setFxBaseBilledInput('');
                setFxOverrideSource('live');
              }}
              options={currencyOptions}
              align="right"
              menuMinWidth={240}
              ariaLabel="Currency"
              searchPlaceholder="Search currency…"
              className="min-h-[54px] px-2.5 tabular-nums"
            />
          </div>
        </div>

        {isForeignTx && evaluatedAmount > 0 && resolvedFxSnapshot && (
          <div
            data-tx-fx-card
            className="rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                Locked Historical FX ({txCurrency} → {currency})
              </span>
              <div className="flex items-center gap-2">
                <span className="font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                  ≈ {formatCurrency(resolvedFxSnapshot.baseAmountSnapshot ?? 0, currency)}
                </span>
                {!isReadOnlyMemberTx && fxOverrideSource !== 'live' && (
                  <button
                    type="button"
                    onClick={() => {
                      setFxRateInput('');
                      setFxBaseBilledInput('');
                      setFxOverrideSource('live');
                    }}
                    className="text-[11px] font-medium text-brand-ink hover:underline"
                  >
                    Reset live
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="tx-fx-rate"
                  className="block text-[11px] font-medium text-[#738291] dark:text-[#8E9EAE] mb-1"
                >
                  FX Rate (1 {txCurrency} = {currency})
                </label>
                <input
                  id="tx-fx-rate"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  disabled={isReadOnlyMemberTx}
                  value={
                    fxOverrideSource === 'manual'
                      ? fxRateInput
                      : String(resolvedFxSnapshot.fxRateAtTx ?? liveFxRate)
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setFxRateInput(val);
                    const num = parseFloat(val);
                    if (Number.isFinite(num) && num > 0) {
                      setFxOverrideSource('manual');
                      setFxBaseBilledInput(String(roundMoney(evaluatedAmount * num)));
                    } else {
                      setFxOverrideSource('live');
                      setFxBaseBilledInput('');
                    }
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-3 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="tx-fx-base-billed"
                  className="block text-[11px] font-medium text-[#738291] dark:text-[#8E9EAE] mb-1"
                >
                  Exact {currency} billed
                </label>
                <input
                  id="tx-fx-base-billed"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  disabled={isReadOnlyMemberTx}
                  value={
                    fxOverrideSource === 'implied'
                      ? fxBaseBilledInput
                      : String(resolvedFxSnapshot.baseAmountSnapshot ?? '')
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    setFxBaseBilledInput(val);
                    const num = parseFloat(val);
                    if (Number.isFinite(num) && num > 0 && evaluatedAmount > 0) {
                      setFxOverrideSource('implied');
                      setFxRateInput(
                        String(Math.round((num / evaluatedAmount) * 1_000_000) / 1_000_000)
                      );
                    } else {
                      setFxOverrideSource('live');
                      setFxRateInput('');
                    }
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-3 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#738291] dark:text-[#8E9EAE]">
              Locked to this entry so future exchange-rate changes will not shift past months.
            </p>
          </div>
        )}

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
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3 text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-brand-ink hover:border-brand-ink/50 transition"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add fee (ATM / platform / FX markup)</span>
              </button>
            ) : (
              <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] p-3 space-y-1.5">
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
                    className="w-full min-h-[42px] rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] pl-9 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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

        {/* Cashback Section on Expenses */}
        {type === 'expense' && !editing?.isReconciliation && (
          <div>
            {!showCashback ? (
              !isReadOnlyMemberTx && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setShowCashback(true);
                  }}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-dashed border-[#1F7A5A]/45 px-3 text-xs font-semibold text-[#1F7A5A] dark:text-[#4ADEA8] hover:bg-[#EAF5F0]/50 dark:hover:bg-[#132C23]/50 transition"
                >
                  <Gift className="h-3.5 w-3.5" />
                  <span>Add cashback rebate (e.g. MariBank 1%)</span>
                </button>
              )
            ) : (
              <div className="rounded-2xl border border-[#1F7A5A]/30 bg-[#EAF5F0]/50 dark:bg-[#132C23]/40 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1F7A5A] dark:text-[#4ADEA8]">
                    <Gift className="h-3.5 w-3.5" />
                    Cashback ({txCurrency} or %)
                  </span>
                  {!isReadOnlyMemberTx && (
                    <button
                      type="button"
                      onClick={() => {
                        setCashbackRaw('');
                        setShowCashback(false);
                      }}
                      className="text-[11px] font-medium text-[#738291] hover:text-[#111820] dark:hover:text-[#F1F5F9]"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['0.5%', '1%', '2%', '3%', '5%'] as const).map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => {
                        triggerHaptic('selection');
                        setCashbackRaw((prev) => (prev === pct ? '' : pct));
                      }}
                      className={`min-h-[26px] rounded-lg px-2 text-[11px] font-semibold tabular-nums transition ${
                        cashbackRaw === pct
                          ? 'bg-[#1F7A5A] text-white'
                          : 'bg-white dark:bg-[#141417] border border-[#1F7A5A]/20 text-[#1F7A5A] dark:text-[#4ADEA8]'
                      }`}
                    >
                      {pct}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    disabled={isReadOnlyMemberTx}
                    value={cashbackRaw}
                    onChange={(e) => setCashbackRaw(e.target.value)}
                    placeholder="e.g. 1% or 15"
                    className="w-full min-h-[38px] rounded-xl border border-[#1F7A5A]/25 bg-white dark:bg-[#141417] px-3 text-xs font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]"
                  />
                  {accounts.length > 0 && (
                    <select
                      aria-label="Account receiving cashback"
                      disabled={isReadOnlyMemberTx}
                      value={cashbackAccountId || accountId || accounts[0]?.id || ''}
                      onChange={(e) => setCashbackAccountId(e.target.value)}
                      className="compact-select min-h-[38px] rounded-xl border border-[#1F7A5A]/25 bg-white dark:bg-[#141417] px-2.5 text-xs font-medium text-[#111820] dark:text-[#F1F5F9]"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          Credit to: {a.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {parsedCashback > 0 && (
                  <p className="text-[11px] font-medium tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
                    +{formatCurrency(parsedCashback, txCurrency)} back · Net cost{' '}
                    {formatCurrency(Math.max(0, evaluatedAmount - parsedCashback), txCurrency)}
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
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                              : 'bg-[#F8F7FC] dark:bg-[#0E0E11] text-[#738291] dark:text-[#8E9EAE] border border-[#E2E0EC] dark:border-[#26262C]'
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
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] pl-10 pr-4 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0E0E11] p-3.5 space-y-2">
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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                    className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
                      Category
                    </label>
                    {!isReadOnlyMemberTx && (
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('selection');
                          setQuickCatGroupId(
                            categoryGroups.find((g) => g.groupType === 'expense')?.id ?? ''
                          );
                          setShowQuickNewCat((v) => !v);
                        }}
                        className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand-ink hover:underline"
                      >
                        <Plus className="h-3 w-3" />
                        <span>New</span>
                      </button>
                    )}
                  </div>
                  <SelectDropdown
                    disabled={isReadOnlyMemberTx}
                    value={categoryId}
                    onChange={setCategoryId}
                    groups={categorySelectGroups}
                    ariaLabel="Category"
                    searchable
                    searchPlaceholder="Search categories…"
                  />
                  {showQuickNewCat && !isReadOnlyMemberTx && (
                    <div className="rounded-xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] p-2.5 space-y-2">
                      <input
                        type="text"
                        maxLength={LIMITS.CATEGORY_NAME_MAX}
                        value={quickCatName}
                        onChange={(e) => setQuickCatName(e.target.value)}
                        placeholder="New category name…"
                        className="w-full min-h-[34px] rounded-lg border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-2.5 text-xs text-[#111820] dark:text-[#F1F5F9]"
                      />
                      {categoryGroups.length > 0 && (
                        <select
                          aria-label="Category parent group"
                          value={quickCatGroupId}
                          onChange={(e) => setQuickCatGroupId(e.target.value)}
                          className="compact-select w-full min-h-[32px] rounded-lg border border-[#E2E0EC] dark:border-[#26262C] bg-white dark:bg-[#141417] px-2 text-xs text-[#111820] dark:text-[#F1F5F9]"
                        >
                          <option value="">No parent group</option>
                          {categoryGroups
                            .filter((g) => g.groupType === 'expense')
                            .map((g) => (
                              <option key={g.id} value={g.id}>
                                Group: {g.name}
                              </option>
                            ))}
                        </select>
                      )}
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowQuickNewCat(false)}
                          className="flex-1 min-h-[30px] rounded-lg border border-[#E2E0EC] dark:border-[#26262C] text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!quickCatName.trim() || creatingQuickCat}
                          onClick={async () => {
                            if (!quickCatName.trim() || creatingQuickCat) return;
                            setCreatingQuickCat(true);
                            try {
                              const created = await saveCategory({
                                name: quickCatName.trim(),
                                monthlyLimit: 0,
                                color: 'violet',
                                icon: 'layers',
                                groupId: quickCatGroupId || undefined,
                                categoryType: 'expense',
                              });
                              if (created) {
                                setCategoryId(created.id);
                                setQuickCatName('');
                                setShowQuickNewCat(false);
                                toast.success(`Created "${created.name}"`);
                              }
                            } finally {
                              setCreatingQuickCat(false);
                            }
                          }}
                          className="btn-primary flex-1 min-h-[30px] rounded-lg text-[11px] font-semibold disabled:opacity-50"
                        >
                          {creatingQuickCat ? 'Adding…' : 'Create'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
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

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Date
              </label>
              <DatePicker
                disabled={isReadOnlyMemberTx}
                value={date}
                onChange={setDate}
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="tx-native-time"
                className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5"
              >
                Time
              </label>
              <input
                id="tx-native-time"
                type="time"
                disabled={isReadOnlyMemberTx}
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-3 tabular-nums text-sm text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Tags (optional)
              </label>
              <input
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                maxLength={LIMITS.MAX_TAGS * (LIMITS.TAG_MAX + 2)}
                disabled={isReadOnlyMemberTx}
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="#date #food #bills"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 tabular-nums text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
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
                          : 'bg-[#F8F7FC] dark:bg-[#0E0E11] border border-[#E2E0EC] dark:border-[#26262C] text-[#4E5D6C] dark:text-[#9AA8B6] hover:border-brand-ink/50'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {!isReadOnlyMemberTx && type !== 'transfer' && (
          <div className="rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] overflow-hidden">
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
                    : 'bg-[#D2CFE0] dark:bg-[#2A2A30]'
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
                    className="bg-white dark:bg-[#141417] min-w-[140px]"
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
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#26262C] bg-[#F8F7FC] dark:bg-[#0E0E11] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-[#FDECEF] dark:bg-[#351820] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}
      </form>
      )}
    </SheetModal>
  );
};
