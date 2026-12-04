import React, {useEffect, useMemo, useState} from 'react';
import {Trash2} from './icons';
import {useFinance} from '../context/FinanceContext';
import {advanceDateByCadence, formatLongDate, getTodayISO} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  buildAccountSelectGroups,
  buildCategorySelectOptions,
  buildCurrencyOptions,
} from '../lib/selectOptions';
import {
  CURRENCIES,
  LIMITS,
  RECURRING_CADENCE_META,
  type CurrencyCode,
  type RecurringCadence,
  type RecurringEndCondition,
  type RecurringItem,
  type RecurringPaymentHandling,
} from '../types/finance';
import {DatePicker} from './DatePicker';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';

interface RecurringModalProps {
  open: boolean;
  editing?: RecurringItem | null;
  defaultScope?: 'mine' | 'together';
  onClose: () => void;
}

const CADENCE_KEYS = Object.keys(RECURRING_CADENCE_META) as RecurringCadence[];

export const RecurringModal: React.FC<RecurringModalProps> = ({
  open,
  editing,
  defaultScope = 'mine',
  onClose,
}) => {
  const {
    user,
    accounts,
    creditCards,
    categories,
    currency,
    togetherSpace,
    saveRecurringItem,
    deleteRecurringItem,
  } = useFinance();

  const [title, setTitle] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [itemCurrency, setItemCurrency] = useState<CurrencyCode>(currency);
  const [cadence, setCadence] = useState<RecurringCadence>('monthly');
  const [nextDueDate, setNextDueDate] = useState(getTodayISO());
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [status, setStatus] = useState<'active' | 'paused'>('active');
  const [paymentHandling, setPaymentHandling] = useState<RecurringPaymentHandling>('manual');
  const [startLater, setStartLater] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endCondition, setEndCondition] = useState<RecurringEndCondition>('forever');
  const [endDate, setEndDate] = useState('');
  const [maxPayments, setMaxPayments] = useState('12');
  const [maxTotalAmount, setMaxTotalAmount] = useState('');
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isReadOnly = Boolean(editing && user && editing.ownerId !== user.uid);
  const currencySymbol = CURRENCIES.find((c) => c.code === itemCurrency)?.symbol ?? '₱';

  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);
  const cadenceOptions = useMemo(
    () => CADENCE_KEYS.map((k) => ({value: k, label: RECURRING_CADENCE_META[k].label})),
    []
  );
  const categoryOptions = useMemo(
    () => buildCategorySelectOptions(categories, {includeFallbackGeneral: true}),
    [categories]
  );
  const accountGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts,
        creditCards,
        includeSharedGrouping: false,
        emptyOptionLabel: 'No linked account',
      }),
    [accounts, creditCards]
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setTitle(editing.title);
      setType(editing.type);
      setAmount(String(editing.amount));
      setItemCurrency(editing.currency);
      setCadence(editing.cadence);
      setNextDueDate(editing.nextDueDate);
      setCategoryId(editing.categoryId);
      setAccountId(editing.accountId ?? '');
      setStatus(editing.status);
      setPaymentHandling(editing.paymentHandling ?? 'manual');
      setStartLater(Boolean(editing.startDate));
      setStartDate(editing.startDate ?? '');
      setEndCondition(editing.endCondition ?? 'forever');
      setEndDate(editing.endDate ?? '');
      setMaxPayments(editing.maxPayments ? String(editing.maxPayments) : '12');
      setMaxTotalAmount(editing.maxTotalAmount ? String(editing.maxTotalAmount) : '');
      setScope(editing.scope ?? 'mine');
      setNote(editing.note);
    } else {
      setTitle('');
      setType('expense');
      setAmount('');
      setItemCurrency(currency);
      setCadence('monthly');
      setNextDueDate(getTodayISO());
      const defaultExpenseCat =
        categories.find((c) => c.categoryType !== 'income') ?? categories[0];
      setCategoryId(defaultExpenseCat?.id ?? 'general');
      setAccountId(accounts[0]?.id ?? '');
      setStatus('active');
      setPaymentHandling('manual');
      setStartLater(false);
      setStartDate('');
      setEndCondition('forever');
      setEndDate('');
      setMaxPayments('12');
      setMaxTotalAmount('');
      setScope(defaultScope === 'together' && togetherSpace ? 'together' : 'mine');
      setNote('');
    }
  }, [open, editing, currency, categories, accounts, defaultScope, togetherSpace]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const numericAmount = parseFloat(amount);
    if (!title.trim()) {
      setError('Enter a bill, subscription, or paycheck name.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }

    const cat = categories.find((c) => c.id === categoryId);
    const acc = accounts.find((a) => a.id === accountId);
    const card = !acc ? creditCards.find((c) => c.id === accountId) : undefined;

    setSaving(true);
    setError('');
    try {
      const resolvedStartDate = startLater && startDate ? startDate : '';
      const resolvedNextDue = resolvedStartDate && resolvedStartDate > nextDueDate ? resolvedStartDate : nextDueDate;
      await saveRecurringItem(
        {
          title: title.trim(),
          type,
          amount: numericAmount,
          currency: itemCurrency,
          cadence,
          nextDueDate: resolvedNextDue,
          categoryId: type === 'income' ? 'income' : cat?.id ?? 'general',
          categoryName: type === 'income' ? 'Salary & Income' : cat?.name ?? 'General',
          accountId: acc?.id ?? card?.id ?? '',
          accountName: acc?.name ?? card?.name ?? '',
          status,
          paymentHandling,
          startDate: resolvedStartDate,
          endCondition,
          endDate: endCondition === 'until_date' ? endDate : '',
          maxPayments: endCondition === 'payments' ? parseInt(maxPayments, 10) || 12 : 0,
          maxTotalAmount: endCondition === 'total' ? parseFloat(maxTotalAmount) || 0 : 0,
          note: note.trim(),
          scope: editing ? editing.scope ?? 'mine' : scope,
        },
        editing?.id,
        editing?.scope
      );
      onClose();
    } catch {
      setError('Could not save recurring item. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || isReadOnly) return;
    setSaving(true);
    try {
      await deleteRecurringItem(editing);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Recurring Item' : 'New Recurring Bill or Income'}
      subtitle={
        isReadOnly
          ? `Added by ${editing?.loggedByName || 'Member'} · View only`
          : 'Track subscriptions, rent, utilities, and scheduled paychecks'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
          {(['expense', 'income'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              disabled={isReadOnly}
              onClick={() => setType(opt)}
              className={`min-h-[40px] rounded-xl text-sm font-medium transition ${
                type === opt
                  ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              {opt === 'expense' ? 'Bill / Subscription' : 'Recurring Income'}
            </button>
          ))}
        </div>

        {togetherSpace && !editing && (
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
            {(['mine', 'together'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setScope(opt)}
                className={`min-h-[38px] rounded-xl text-xs font-medium transition truncate px-2 ${
                  scope === opt
                    ? 'bg-white dark:bg-[#262338] text-brand-ink shadow-xs'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {opt === 'mine' ? 'Mine (Private)' : `${togetherSpace.name} (Shared)`}
              </button>
            ))}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Name
          </label>
          <input
            type="text"
            required
            maxLength={LIMITS.MERCHANT_MAX}
            disabled={isReadOnly}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={type === 'income' ? 'e.g. Monthly Salary, Retainer' : 'e.g. Spotify Duo, Condo Rent, Converge Fiber'}
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Amount
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 tabular-nums text-base text-[#4E5D6C] dark:text-[#9AA8B6]">
                {currencySymbol}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0.01"
                max={LIMITS.AMOUNT_MAX}
                required
                disabled={isReadOnly}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[48px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-11 pr-4 text-lg tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Currency
            </label>
            <SelectDropdown
              disabled={isReadOnly}
              value={itemCurrency}
              onChange={(val) => setItemCurrency(val as CurrencyCode)}
              options={currencyOptions}
              align="right"
              menuMinWidth={240}
              ariaLabel="Currency"
              searchPlaceholder="Search currency…"
              className="min-h-[48px] tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Cadence
            </label>
            <SelectDropdown
              disabled={isReadOnly}
              value={cadence}
              onChange={(val) => setCadence(val as RecurringCadence)}
              options={cadenceOptions}
              ariaLabel="Cadence"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Next Due Date
            </label>
            <DatePicker
              disabled={isReadOnly}
              value={nextDueDate}
              onChange={setNextDueDate}
              align="right"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {type === 'expense' && (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Category
              </label>
              <SelectDropdown
                disabled={isReadOnly}
                value={categoryId}
                onChange={setCategoryId}
                options={categoryOptions}
                ariaLabel="Category"
                searchPlaceholder="Search categories…"
              />
            </div>
          )}

          <div className={type === 'income' ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Linked Account / Card
            </label>
            <SelectDropdown
              disabled={isReadOnly}
              value={accountId}
              onChange={setAccountId}
              groups={accountGroups}
              placeholder="No linked account"
              ariaLabel="Linked Account or Card"
              searchable
              searchPlaceholder="Search accounts or cards…"
            />
          </div>
        </div>

        {/* Payment Handling: Auto-deduct vs Manual mark */}
        <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
            Payment Handling
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                {id: 'auto', label: 'Auto-deduct'},
                {id: 'manual', label: 'Manual mark'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  triggerHaptic('selection');
                  setPaymentHandling(opt.id);
                }}
                className={`min-h-[36px] rounded-xl border text-xs font-semibold transition ${
                  paymentHandling === opt.id
                    ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                    : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#738291] dark:text-[#8A99A8]">
            {paymentHandling === 'auto'
              ? 'stakd logs and deducts this automatically on the due date (with 1-tap Undo).'
              : 'Appears in Due Soon & Notifications until you tap Mark Paid.'}
          </p>
        </div>

        {/* Start Later Toggle */}
        <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">Start later</p>
              <p className="text-[11px] text-[#738291] dark:text-[#8A99A8]">
                Pick a future date before this schedule begins
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={startLater}
              disabled={isReadOnly}
              onClick={() => {
                triggerHaptic('selection');
                setStartLater((v) => {
                  const next = !v;
                  if (next && !startDate) {
                    setStartDate(advanceDateByCadence(nextDueDate || getTodayISO(), cadence));
                  }
                  return next;
                });
              }}
              className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-1 transition-colors ${
                startLater ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#312D46]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white dark:bg-[#141224] transition-transform ${
                  startLater ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          {startLater && (
            <DatePicker
              disabled={isReadOnly}
              value={startDate || nextDueDate}
              onChange={(d) => {
                setStartDate(d);
                if (d > nextDueDate) setNextDueDate(d);
              }}
            />
          )}
        </div>

        {/* End Condition */}
        <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
            End Condition
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                {id: 'forever', label: 'Forever'},
                {id: 'until_date', label: 'Until date'},
                {id: 'payments', label: 'Payments'},
                {id: 'total', label: 'Total'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  triggerHaptic('selection');
                  setEndCondition(opt.id);
                }}
                className={`min-h-[34px] rounded-xl border text-[11px] font-semibold transition ${
                  endCondition === opt.id
                    ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                    : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {endCondition === 'until_date' && (
            <DatePicker
              disabled={isReadOnly}
              value={endDate || advanceDateByCadence(nextDueDate, 'yearly')}
              onChange={setEndDate}
            />
          )}
          {endCondition === 'payments' && (
            <input
              type="number"
              min="1"
              max="999"
              disabled={isReadOnly}
              value={maxPayments}
              onChange={(e) => setMaxPayments(e.target.value)}
              placeholder="Stop after how many payments (e.g. 12)"
              className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9]"
            />
          )}
          {endCondition === 'total' && (
            <input
              type="number"
              min="1"
              step="any"
              disabled={isReadOnly}
              value={maxTotalAmount}
              onChange={(e) => setMaxTotalAmount(e.target.value)}
              placeholder={`Stop after total reaches (${itemCurrency})`}
              className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9]"
            />
          )}

          <p className="text-[11px] text-[#738291] dark:text-[#8A99A8]">
            {endCondition === 'forever'
              ? 'Repeats until you pause or delete it.'
              : endCondition === 'until_date'
                ? `Auto-pauses after ${endDate ? formatLongDate(endDate) : 'selected end date'}.`
                : endCondition === 'payments'
                  ? `Auto-pauses after ${parseInt(maxPayments, 10) || 12} logged payments.`
                  : `Auto-pauses once cumulative logged amount reaches target.`}
          </p>
        </div>

        {/* Plain-English Schedule Preview */}
        <div className="rounded-2xl border border-brand-ink/20 bg-[#EFEBFD]/70 dark:bg-[#231B42]/70 px-3.5 py-2.5 space-y-0.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-brand-ink">
            Schedule Preview
          </span>
          <p className="text-xs leading-relaxed text-[#111820] dark:text-[#F1F5F9]">
            Next {type === 'income' ? 'income' : 'payment'} is scheduled for{' '}
            <strong>{formatLongDate(startLater && startDate && startDate > nextDueDate ? startDate : nextDueDate)}</strong>
            {' '}({paymentHandling === 'auto' ? 'Auto-deduct' : 'Manual mark'}). The cycle after that falls on{' '}
            <strong>{formatLongDate(advanceDateByCadence(startLater && startDate && startDate > nextDueDate ? startDate : nextDueDate, cadence))}</strong>.
          </p>
        </div>

        {editing && (
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
            {(['active', 'paused'] as const).map((st) => (
              <button
                key={st}
                type="button"
                disabled={isReadOnly}
                onClick={() => setStatus(st)}
                className={`min-h-[38px] rounded-xl text-xs font-medium capitalize transition ${
                  status === st
                    ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Note (optional)
          </label>
          <input
            type="text"
            maxLength={LIMITS.NOTE_MAX}
            disabled={isReadOnly}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Auto-debit, account number, or billing memo"
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}

        {!isReadOnly && (
          <div className="flex items-center gap-3 pt-2">
            {/* Payment Handling: Auto-deduct vs Manual mark */}
        <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
            Payment Handling
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                {id: 'auto', label: 'Auto-deduct'},
                {id: 'manual', label: 'Manual mark'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  triggerHaptic('selection');
                  setPaymentHandling(opt.id);
                }}
                className={`min-h-[36px] rounded-xl border text-xs font-semibold transition ${
                  paymentHandling === opt.id
                    ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                    : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-[#738291] dark:text-[#8A99A8]">
            {paymentHandling === 'auto'
              ? 'stakd logs and deducts this automatically on the due date (with 1-tap Undo).'
              : 'Appears in Due Soon & Notifications until you tap Mark Paid.'}
          </p>
        </div>

        {/* Start Later Toggle */}
        <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">Start later</p>
              <p className="text-[11px] text-[#738291] dark:text-[#8A99A8]">
                Pick a future date before this schedule begins
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={startLater}
              disabled={isReadOnly}
              onClick={() => {
                triggerHaptic('selection');
                setStartLater((v) => {
                  const next = !v;
                  if (next && !startDate) {
                    setStartDate(advanceDateByCadence(nextDueDate || getTodayISO(), cadence));
                  }
                  return next;
                });
              }}
              className={`relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-1 transition-colors ${
                startLater ? 'bg-brand-track' : 'bg-[#D2CFE0] dark:bg-[#312D46]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white dark:bg-[#141224] transition-transform ${
                  startLater ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          {startLater && (
            <DatePicker
              disabled={isReadOnly}
              value={startDate || nextDueDate}
              onChange={(d) => {
                setStartDate(d);
                if (d > nextDueDate) setNextDueDate(d);
              }}
            />
          )}
        </div>

        {/* End Condition */}
        <div className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[#0F0D18] p-3 space-y-2.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8A99A8]">
            End Condition
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                {id: 'forever', label: 'Forever'},
                {id: 'until_date', label: 'Until date'},
                {id: 'payments', label: 'Payments'},
                {id: 'total', label: 'Total'},
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={isReadOnly}
                onClick={() => {
                  triggerHaptic('selection');
                  setEndCondition(opt.id);
                }}
                className={`min-h-[34px] rounded-xl border text-[11px] font-semibold transition ${
                  endCondition === opt.id
                    ? 'border-brand-ink bg-[#EFEBFD] dark:bg-[#231B42] text-brand-ink'
                    : 'border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {endCondition === 'until_date' && (
            <DatePicker
              disabled={isReadOnly}
              value={endDate || advanceDateByCadence(nextDueDate, 'yearly')}
              onChange={setEndDate}
            />
          )}
          {endCondition === 'payments' && (
            <input
              type="number"
              min="1"
              max="999"
              disabled={isReadOnly}
              value={maxPayments}
              onChange={(e) => setMaxPayments(e.target.value)}
              placeholder="Stop after how many payments (e.g. 12)"
              className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9]"
            />
          )}
          {endCondition === 'total' && (
            <input
              type="number"
              min="1"
              step="any"
              disabled={isReadOnly}
              value={maxTotalAmount}
              onChange={(e) => setMaxTotalAmount(e.target.value)}
              placeholder={`Stop after total reaches (${itemCurrency})`}
              className="w-full min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-white dark:bg-[#14121F] px-3 text-xs tabular-nums text-[#111820] dark:text-[#F1F5F9]"
            />
          )}

          <p className="text-[11px] text-[#738291] dark:text-[#8A99A8]">
            {endCondition === 'forever'
              ? 'Repeats until you pause or delete it.'
              : endCondition === 'until_date'
                ? `Auto-pauses after ${endDate ? formatLongDate(endDate) : 'selected end date'}.`
                : endCondition === 'payments'
                  ? `Auto-pauses after ${parseInt(maxPayments, 10) || 12} logged payments.`
                  : `Auto-pauses once cumulative logged amount reaches target.`}
          </p>
        </div>

        {/* Plain-English Schedule Preview */}
        <div className="rounded-2xl border border-brand-ink/20 bg-[#EFEBFD]/70 dark:bg-[#231B42]/70 px-3.5 py-2.5 space-y-0.5">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-brand-ink">
            Schedule Preview
          </span>
          <p className="text-xs leading-relaxed text-[#111820] dark:text-[#F1F5F9]">
            Next {type === 'income' ? 'income' : 'payment'} is scheduled for{' '}
            <strong>{formatLongDate(startLater && startDate && startDate > nextDueDate ? startDate : nextDueDate)}</strong>
            {' '}({paymentHandling === 'auto' ? 'Auto-deduct' : 'Manual mark'}). The cycle after that falls on{' '}
            <strong>{formatLongDate(advanceDateByCadence(startLater && startDate && startDate > nextDueDate ? startDate : nextDueDate, cadence))}</strong>.
          </p>
        </div>

        {editing && (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-medium text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium disabled:opacity-60"
            >
              {saving ? 'Saving…' : editing ? 'Save Changes' : 'Save Recurring'}
            </button>
          </div>
        )}
      </form>
    </SheetModal>
  );
};
