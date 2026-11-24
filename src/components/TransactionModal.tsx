import React, {useEffect, useMemo, useState} from 'react';
import {Repeat, Trash2} from 'lucide-react';
import {motion} from 'motion/react';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
import {advanceDateByCadence, formatCurrency, formatShortDate, getTodayISO} from '../lib/format';
import {convertAmount} from '../lib/fx';
import {triggerHaptic} from '../lib/haptics';
import {findMatchingRecurringItem} from '../lib/recurring';
import {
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
    accounts,
    creditCards,
    categories,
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
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [tagsRaw, setTagsRaw] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [cadence, setCadence] = useState<RecurringCadence>('monthly');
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

  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);
  const categoryOptions = useMemo(
    () => buildCategorySelectOptions(categories, {includeFallbackGeneral: true}),
    [categories]
  );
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
    const num = parseFloat(amount);
    if (!toAccount || !Number.isFinite(num) || num <= 0) return 0;
    if (txCurrency === toAccount.currency) return num;
    return Math.round(convertAmount(num, txCurrency, toAccount.currency, fxRates) * 100) / 100;
  }, [amount, txCurrency, toAccount, fxRates]);

  useEffect(() => {
    if (!open) return;
    setError('');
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
      setCategoryId(categories[0]?.id ?? 'general');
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
    const numericAmount = parseFloat(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid amount greater than zero.');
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
          tags: parsedTags,
          scope: editing ? editing.scope ?? 'mine' : scope,
          recurringCadence: type !== 'transfer' && isRecurring ? cadence : undefined,
        },
        editing?.id,
        editing?.scope
      );
      onClose();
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
              className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium text-white disabled:opacity-60 active:scale-[0.99] transition"
            >
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Transaction'}
            </button>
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
              }}
              className={`relative min-h-[42px] rounded-xl text-sm font-medium transition-colors ${
                type === option
                  ? 'text-[#111820] dark:text-[#F1F5F9]'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-[#F1F5F9] disabled:opacity-40'
              }`}
            >
              {type === option && (
                <motion.span
                  layoutId="tx-modal-type-pill"
                  transition={FLUID_SPRINGS.indicator}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-white dark:bg-[#262338] shadow-xs"
                />
              )}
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
                className={`relative min-h-[38px] rounded-xl text-xs font-medium truncate px-2 transition-colors ${
                  scope === opt
                    ? 'text-[#5B3FD1] dark:text-[#A78BFA]'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {scope === opt && (
                  <motion.span
                    layoutId="tx-modal-scope-pill"
                    transition={FLUID_SPRINGS.indicator}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-white dark:bg-[#262338] shadow-xs"
                  />
                )}
                <span className="relative z-10">
                  {opt === 'mine' ? 'Mine (Private)' : `${togetherSpace.name} (Shared)`}
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              {type === 'transfer' ? 'Amount Sent' : 'Amount'}
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-lg text-[#738291] dark:text-[#6E7E8F]">
                {currencySymbol}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                max={LIMITS.AMOUNT_MAX}
                required
                disabled={isReadOnlyMemberTx}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[54px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-12 pr-4 font-mono text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#94A3B3] dark:placeholder:text-[#4E5E6F] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>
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
              className="min-h-[54px] font-mono"
            />
          </div>
        </div>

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
                  <span className="font-mono text-xs text-[#738291] dark:text-[#6E7E8F]">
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
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 font-mono text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
                />
              </div>
            )}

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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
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
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                  {type === 'income' ? 'Income Label' : 'Category'}
                </label>
                {type === 'income' ? (
                  <input
                    type="text"
                    maxLength={LIMITS.CATEGORY_NAME_MAX}
                    disabled={isReadOnlyMemberTx}
                    value={incomeSource}
                    onChange={(e) => setIncomeSource(e.target.value)}
                    placeholder="Salary & Income"
                    className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
                  />
                ) : (
                  <SelectDropdown
                    disabled={isReadOnlyMemberTx}
                    value={categoryId}
                    onChange={setCategoryId}
                    options={categoryOptions}
                    ariaLabel="Category"
                    searchPlaceholder="Search categories…"
                  />
                )}
              </div>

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
              className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 font-mono text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
            />
          </div>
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
                <Repeat className="h-3.5 w-3.5 shrink-0 text-[#5B3FD1] dark:text-[#A78BFA]" />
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
                className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-1 transition-colors duration-200 ${
                  isRecurring
                    ? 'bg-[#5B3FD1] justify-end'
                    : 'bg-[#D2CFE0] dark:bg-[#312D46] justify-start'
                }`}
              >
                <motion.span
                  layout
                  transition={FLUID_SPRINGS.indicator}
                  className="inline-block h-4 w-4 rounded-full bg-white shadow-xs"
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
                <p className="text-[11px] text-[#738291] dark:text-[#6E7E8F]">
                  Next due date will be set to{' '}
                  <span className="font-mono font-medium text-[#111820] dark:text-[#F1F5F9]">
                    {formatShortDate(previewNextDueDate)}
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
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#6E7E8F] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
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
