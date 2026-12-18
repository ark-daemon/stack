import React, {useEffect, useMemo, useState} from 'react';
import {Trash2} from './icons';
import {useFinance} from '../context/FinanceContext';
import {formatNumericInput, parseNumericInput} from '../lib/format';
import {buildAccountSelectGroups} from '../lib/selectOptions';
import {
  ACCENT_TONE_PICKER_KEYS,
  CATEGORY_COLOR_META,
  CURRENCIES,
  LIMITS,
  type CategoryColor,
  type CategoryIconKey,
  type CurrencyCode,
  type Goal,
  type GoalStatus,
} from '../types/finance';
import {CurrencyPicker} from './CurrencyPicker';
import {DatePicker} from './DatePicker';
import {IconPicker} from './IconPicker';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';
import {SpaceDropdown} from './SpaceDropdown';

interface GoalModalProps {
  open: boolean;
  editing?: Goal | null;
  defaultScope?: 'mine' | 'together';
  onClose: () => void;
}

const COLOR_KEYS = ACCENT_TONE_PICKER_KEYS;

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
  const [scope, setScope] = useState<'mine' | 'together'>('mine');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const isReadOnly = Boolean(editing && user && editing.ownerId !== user.uid);
  const currencySymbol = CURRENCIES.find((c) => c.code === goalCurrency)?.symbol ?? '₱';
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
    if (editing) {
      setName(editing.name);
      setTargetAmount(formatNumericInput(editing.targetAmount));
      setCurrentAmount(formatNumericInput(editing.currentAmount));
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
    const targetVal = parseNumericInput(targetAmount);
    const currentVal = parseNumericInput(currentAmount || '0');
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
      footer={
        !isReadOnly ? (
          <div className="flex items-center gap-3">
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
              form="goal-modal-form"
              disabled={saving}
              className="btn-primary flex-1 min-h-[46px] rounded-2xl px-5 text-sm font-medium"
            >
              {saving ? 'Saving…' : editing ? 'Save Goal' : 'Create Goal'}
            </button>
          </div>
        ) : undefined
      }
    >
      <form id="goal-modal-form" onSubmit={handleSubmit} className="space-y-4">
        {!editing && (
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Space
            </label>
            <SpaceDropdown
              mode="picker"
              value={scope}
              onChange={setScope}
              ariaLabel="Goal space"
            />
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
            placeholder="e.g. Emergency Fund or Japan Trip"
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Target
            </label>
            <div className="relative">
              <span
                className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 tabular-nums text-sm transition-colors ${
                  targetAmount
                    ? 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    : 'text-[#9AA3B0] dark:text-[#747482]'
                }`}
              >
                {currencySymbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                required
                disabled={isReadOnly}
                value={targetAmount}
                onChange={(e) => setTargetAmount(formatNumericInput(e.target.value))}
                placeholder="100,000"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-8 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Saved so far
            </label>
            <div className="relative">
              <span
                className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 tabular-nums text-sm transition-colors ${
                  currentAmount && currentAmount !== '0'
                    ? 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                    : 'text-[#9AA3B0] dark:text-[#747482]'
                }`}
              >
                {currencySymbol}
              </span>
              <input
                type="text"
                inputMode="decimal"
                disabled={isReadOnly}
                value={currentAmount}
                onChange={(e) => setCurrentAmount(formatNumericInput(e.target.value))}
                placeholder="0"
                className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-8 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
              />
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Currency
            </label>
            <CurrencyPicker
              disabled={isReadOnly}
              value={goalCurrency}
              onChange={setGoalCurrency}
              compactTrigger
              align="right"
              ariaLabel="Currency"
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
                      ? 'seg-pill-active'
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
          <div className="grid grid-cols-6 gap-2 p-1.5">
            {(COLOR_KEYS.includes(color) ? COLOR_KEYS : [color, ...COLOR_KEYS]).map((key) => {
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
                  className={`flex min-h-[44px] sm:min-h-[34px] w-full items-center justify-center rounded-xl transition ${
                    active
                      ? 'ring-2 ring-[#111820] dark:ring-[#F1F5F9] ring-offset-2 ring-offset-white dark:ring-offset-[#18181A]'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{backgroundColor: meta.hex}}
                />
              );
            })}
          </div>
        </div>

        <IconPicker
          value={icon}
          onChange={setIcon}
          color={color}
          disabled={isReadOnly}
          label="Icon or Emoji"
        />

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
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        {error && (
          <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}
      </form>
    </SheetModal>
  );
};
