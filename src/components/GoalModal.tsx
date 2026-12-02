import React, {useEffect, useMemo, useState} from 'react';
import {Search, Trash2} from 'lucide-react';
import {useFinance} from '../context/FinanceContext';
import {buildAccountSelectGroups, buildCurrencyOptions} from '../lib/selectOptions';
import {
  CATEGORY_COLOR_META,
  CURRENCIES,
  LIMITS,
  type CategoryColor,
  type CategoryIconKey,
  type CurrencyCode,
  type Goal,
  type GoalStatus,
} from '../types/finance';
import {CATEGORY_ICON_OPTIONS, CategoryIcon} from './CategoryIcon';
import {DatePicker} from './DatePicker';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';

interface GoalModalProps {
  open: boolean;
  editing?: Goal | null;
  defaultScope?: 'mine' | 'together';
  onClose: () => void;
}

const COLOR_KEYS = Object.keys(CATEGORY_COLOR_META) as CategoryColor[];

export const GoalModal: React.FC<GoalModalProps> = ({
  open,
  editing,
  defaultScope = 'mine',
  onClose,
}) => {
  const {user, accounts, currency, togetherSpace, saveGoal, deleteGoal} = useFinance();

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [goalCurrency, setGoalCurrency] = useState<CurrencyCode>(currency);
  const [targetDate, setTargetDate] = useState('');
  const [linkedAccountId, setLinkedAccountId] = useState('');
  const [status, setStatus] = useState<GoalStatus>('active');
  const [color, setColor] = useState<CategoryColor>('sage');
  const [icon, setIcon] = useState<CategoryIconKey>('sparkles');
  const [iconSearch, setIconSearch] = useState('');
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const filteredIcons = useMemo(() => {
    const q = iconSearch.trim().toLowerCase();
    return q
      ? CATEGORY_ICON_OPTIONS.filter(
          (o) => o.label.toLowerCase().includes(q) || o.key.toLowerCase().includes(q)
        )
      : CATEGORY_ICON_OPTIONS;
  }, [iconSearch]);

  const isReadOnly = Boolean(editing && user && editing.ownerId !== user.uid);
  const currencySymbol = CURRENCIES.find((c) => c.code === goalCurrency)?.symbol ?? '₱';
  const currencyOptions = useMemo(() => buildCurrencyOptions(true), []);
  const linkedAccountGroups = useMemo(
    () =>
      buildAccountSelectGroups({
        accounts,
        includeSharedGrouping: false,
        includeCreditCards: false,
        emptyOptionLabel: 'None',
      }),
    [accounts]
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setIconSearch('');
    if (editing) {
      setName(editing.name);
      setTargetAmount(String(editing.targetAmount));
      setCurrentAmount(String(editing.currentAmount));
      setGoalCurrency(editing.currency);
      setTargetDate(editing.targetDate ?? '');
      setLinkedAccountId(editing.linkedAccountId ?? '');
      setStatus(editing.status);
      setColor(editing.color);
      setIcon(editing.icon);
      setScope(editing.scope ?? 'mine');
      setNote(editing.note);
    } else {
      setName('');
      setTargetAmount('');
      setCurrentAmount('0');
      setGoalCurrency(currency);
      setTargetDate('');
      setLinkedAccountId('');
      setStatus('active');
      setColor('sage');
      setIcon('plane');
      setScope(defaultScope === 'together' && togetherSpace ? 'together' : 'mine');
      setNote('');
    }
  }, [open, editing, currency, defaultScope, togetherSpace]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const targetVal = parseFloat(targetAmount);
    const currentVal = parseFloat(currentAmount || '0');
    if (!name.trim()) {
      setError('Enter a goal name.');
      return;
    }
    if (!Number.isFinite(targetVal) || targetVal <= 0) {
      setError('Enter a target amount greater than zero.');
      return;
    }
    if (!Number.isFinite(currentVal) || currentVal < 0) {
      setError('Enter a valid saved amount.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await saveGoal(
        {
          name: name.trim(),
          targetAmount: targetVal,
          currentAmount: currentVal,
          currency: goalCurrency,
          targetDate: targetDate || '',
          linkedAccountId: linkedAccountId || undefined,
          status,
          color,
          icon,
          note: note.trim(),
          scope: editing ? editing.scope ?? 'mine' : scope,
        },
        editing?.id,
        editing?.scope
      );
      onClose();
    } catch {
      setError('Could not save goal. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing || isReadOnly) return;
    setSaving(true);
    try {
      await deleteGoal(editing);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Goal' : 'New Savings Goal'}
      subtitle={
        isReadOnly
          ? `Created by ${editing?.ownerName || 'Member'} · View only`
          : 'Track progress toward milestones, trips, or emergency reserves'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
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
            Goal Name
          </label>
          <input
            type="text"
            required
            maxLength={LIMITS.ACCOUNT_NAME_MAX}
            disabled={isReadOnly}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Emergency Fund, Japan Autumn Trip, House Downpayment"
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Target
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                {currencySymbol}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="1"
                max={LIMITS.AMOUNT_MAX}
                required
                disabled={isReadOnly}
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="100000"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-8 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Saved so far
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                {currencySymbol}
              </span>
              <input
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                max={LIMITS.AMOUNT_MAX}
                disabled={isReadOnly}
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                placeholder="0"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-8 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Currency
            </label>
            <SelectDropdown
              disabled={isReadOnly}
              value={goalCurrency}
              onChange={(val) => setGoalCurrency(val as CurrencyCode)}
              options={currencyOptions}
              align="right"
              menuMinWidth={240}
              ariaLabel="Currency"
              searchPlaceholder="Search currency…"
              className="tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Target Date (optional)
            </label>
            <DatePicker
              disabled={isReadOnly}
              value={targetDate}
              onChange={setTargetDate}
              placeholder="No target date"
              clearable
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Linked Account (optional)
            </label>
            <SelectDropdown
              disabled={isReadOnly}
              value={linkedAccountId}
              onChange={setLinkedAccountId}
              groups={linkedAccountGroups}
              placeholder="None"
              ariaLabel="Linked Account"
              searchPlaceholder="Search accounts…"
            />
          </div>
        </div>

        {editing && (
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Status
            </label>
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl surface-recessed p-1">
              {(['active', 'completed', 'archived'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setStatus(st)}
                  className={`min-h-[36px] rounded-xl text-xs font-medium capitalize transition ${
                    status === st
                      ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                      : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-2">
            Accent Tone
          </label>
          <div className="flex flex-wrap gap-2">
            {COLOR_KEYS.map((key) => {
              const meta = CATEGORY_COLOR_META[key];
              const active = color === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setColor(key)}
                  title={meta.label}
                  aria-label={meta.label}
                  className={`flex h-8 w-8 items-center justify-center rounded-xl transition ${
                    active
                      ? 'ring-2 ring-[#111820] dark:ring-[#F1F5F9] ring-offset-2 ring-offset-white dark:ring-offset-[#14121F]'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{backgroundColor: meta.hex}}
                />
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
              Icon ({CATEGORY_ICON_OPTIONS.length})
            </label>
            <div className="relative w-40">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#738291]" />
              <input
                type="text"
                disabled={isReadOnly}
                value={iconSearch}
                onChange={(e) => setIconSearch(e.target.value)}
                placeholder="Search icons…"
                aria-label="Search icons"
                className="w-full min-h-[32px] rounded-xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-8 pr-2.5 text-xs text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5 max-h-44 overflow-y-auto pr-0.5">
            {filteredIcons.map((opt) => {
              const active = icon === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setIcon(opt.key)}
                  title={opt.label}
                  aria-label={opt.label}
                  className={`flex min-h-[40px] items-center justify-center rounded-xl border transition ${
                    active
                      ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                      : 'border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B]'
                  }`}
                >
                  <CategoryIcon icon={opt.key} className="h-4 w-4" />
                </button>
              );
            })}
          </div>
        </div>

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
            placeholder="Target breakdown or motivation"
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
              {saving ? 'Saving…' : editing ? 'Save Goal' : 'Create Goal'}
            </button>
          </div>
        )}
      </form>
    </SheetModal>
  );
};
