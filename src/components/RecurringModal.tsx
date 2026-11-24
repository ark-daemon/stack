import React, {useEffect, useMemo, useState} from 'react';
import {Trash2} from 'lucide-react';
import {useFinance} from '../context/FinanceContext';
import {getTodayISO} from '../lib/format';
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
  type RecurringItem,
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
      setScope(editing.scope ?? 'mine');
      setNote(editing.note);
    } else {
      setTitle('');
      setType('expense');
      setAmount('');
      setItemCurrency(currency);
      setCadence('monthly');
      setNextDueDate(getTodayISO());
      setCategoryId(categories[0]?.id ?? 'general');
      setAccountId(accounts[0]?.id ?? '');
      setStatus('active');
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
      await saveRecurringItem(
        {
          title: title.trim(),
          type,
          amount: numericAmount,
          currency: itemCurrency,
          cadence,
          nextDueDate,
          categoryId: type === 'income' ? 'income' : cat?.id ?? 'general',
          categoryName: type === 'income' ? 'Salary & Income' : cat?.name ?? 'General',
          accountId: acc?.id ?? card?.id ?? '',
          accountName: acc?.name ?? card?.name ?? '',
          status,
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
                    ? 'bg-white dark:bg-[#262338] text-[#5B3FD1] dark:text-[#A78BFA] shadow-xs'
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
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Amount
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-base text-[#4E5D6C] dark:text-[#9AA8B6]">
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
                className="w-full min-h-[48px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-11 pr-4 font-mono text-lg tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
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
              className="min-h-[48px] font-mono"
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
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}

        {!isReadOnly && (
          <div className="flex items-center gap-3 pt-2">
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
