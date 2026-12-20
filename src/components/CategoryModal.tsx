import React, {useEffect, useMemo, useState} from 'react';
import {Trash2} from './icons';
import {useFinance} from '../context/FinanceContext';
import {formatNumericInput, parseNumericInput} from '../lib/format';
import {
  ACCENT_TONE_PICKER_KEYS,
  CATEGORY_COLOR_META,
  CURRENCIES,
  LIMITS,
  type BudgetCategory,
  type CategoryColor,
  type CategoryIconKey,
} from '../types/finance';
import {IconPicker} from './IconPicker';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';

interface CategoryModalProps {
  open: boolean;
  editing?: BudgetCategory | null;
  defaultGroupId?: string;
  defaultCategoryType?: 'expense' | 'income';
  onClose: () => void;
}

const COLOR_KEYS = ACCENT_TONE_PICKER_KEYS;

export const CategoryModal: React.FC<CategoryModalProps> = ({
  open,
  editing,
  defaultGroupId,
  defaultCategoryType = 'expense',
  onClose,
}) => {
  const {currency, categoryGroups, saveCategory, deleteCategory} = useFinance();
  const currencySymbol = CURRENCIES.find((c) => c.code === currency)?.symbol ?? '₱';

  const [name, setName] = useState('');
  const [monthlyLimit, setMonthlyLimit] = useState('');
  const [categoryType, setCategoryType] = useState<'expense' | 'income'>('expense');
  const [groupId, setGroupId] = useState('');
  const [color, setColor] = useState<CategoryColor>('sage');
  const [icon, setIcon] = useState<CategoryIconKey>('layers');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setName(editing.name);
      setMonthlyLimit(formatNumericInput(editing.monthlyLimit));
      setCategoryType(editing.categoryType ?? 'expense');
      setGroupId(editing.groupId ?? '');
      setColor(editing.color);
      setIcon(editing.icon);
    } else {
      setName('');
      setMonthlyLimit(defaultCategoryType === 'income' ? '0' : '');
      setCategoryType(defaultCategoryType);
      setGroupId(defaultGroupId ?? '');
      setColor('sage');
      setIcon('layers');
    }
  }, [open, editing, defaultGroupId, defaultCategoryType]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const limitVal = parseNumericInput(monthlyLimit || '0');
    if (!name.trim()) {
      setError('Enter a category name.');
      return;
    }
    if (!Number.isFinite(limitVal) || limitVal < 0) {
      setError('Enter a valid monthly spending limit.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await saveCategory(
        {
          name: name.trim(),
          monthlyLimit: categoryType === 'income' ? 0 : limitVal,
          color,
          icon,
          groupId: groupId || undefined,
          categoryType,
        },
        editing?.id
      );
      onClose();
    } catch {
      setError('Could not save category. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await deleteCategory(editing.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const groupOptions = useMemo(
    () => [
      {value: '', label: 'Ungrouped'},
      ...categoryGroups
        .filter((g) => g.groupType === categoryType)
        .map((g) => ({value: g.id, label: g.name})),
    ],
    [categoryGroups, categoryType]
  );

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Category' : 'New Category'}
      subtitle="Track spending or income under a custom label, icon, and optional monthly limit"
      footer={
        <div className="flex items-center gap-2.5">
          {editing && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="inline-flex h-10 min-h-0 items-center justify-center gap-1.5 rounded-xl border border-[#C84050]/25 dark:border-[#F87D8A]/25 px-4 text-sm font-semibold text-[#C84050] dark:text-[#F87D8A] hover:bg-[#FCEEEF] dark:hover:bg-[#32171D] transition"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
          <button
            type="submit"
            form="category-modal-form"
            disabled={saving}
            className="btn-primary flex-1 h-10 min-h-0 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            {saving ? 'Saving…' : editing ? 'Save Category' : 'Create Category'}
          </button>
        </div>
      }
    >
      <form id="category-modal-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-0.5 rounded-xl surface-recessed filter-track-compact p-0.5 h-9">
          {(['expense', 'income'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setCategoryType(opt);
                setGroupId('');
              }}
              className={`min-h-[38px] rounded-xl text-sm font-medium transition ${
                categoryType === opt
                  ? 'seg-pill-active'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              {opt === 'expense' ? 'Expense' : 'Income'}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Category Name
          </label>
          <input
            type="text"
            maxLength={LIMITS.CATEGORY_NAME_MAX}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={categoryType === 'income' ? 'e.g. Salary, Freelance, Dividends' : 'e.g. Groceries & Dining'}
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
              Category Group
            </label>
            <SelectDropdown
              value={groupId}
              onChange={setGroupId}
              options={groupOptions}
              ariaLabel="Category Group"
            />
          </div>

          {categoryType === 'expense' && (
            <div>
              <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
                Monthly Limit ({currency})
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 tabular-nums text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
                  {currencySymbol}
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={monthlyLimit}
                  onChange={(e) => setMonthlyLimit(formatNumericInput(e.target.value))}
                  placeholder="0"
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] pl-9 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            </div>
          )}
        </div>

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
          label="Icon or Emoji"
        />

        {error && (
          <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}
      </form>
    </SheetModal>
  );
};
