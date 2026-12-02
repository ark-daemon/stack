import React, {useEffect, useMemo, useState} from 'react';
import {Search, Trash2} from 'lucide-react';
import {useFinance} from '../context/FinanceContext';
import {
  CATEGORY_COLOR_META,
  CURRENCIES,
  LIMITS,
  type BudgetCategory,
  type CategoryColor,
  type CategoryIconKey,
} from '../types/finance';
import {CATEGORY_ICON_OPTIONS, CategoryIcon} from './CategoryIcon';
import {SelectDropdown} from './SelectDropdown';
import {SheetModal} from './SheetModal';

interface CategoryModalProps {
  open: boolean;
  editing?: BudgetCategory | null;
  defaultGroupId?: string;
  defaultCategoryType?: 'expense' | 'income';
  onClose: () => void;
}

const COLOR_KEYS = Object.keys(CATEGORY_COLOR_META) as CategoryColor[];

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
  const [iconSearch, setIconSearch] = useState('');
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

  useEffect(() => {
    if (!open) return;
    setError('');
    setIconSearch('');
    if (editing) {
      setName(editing.name);
      setMonthlyLimit(String(editing.monthlyLimit));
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
    const limitVal = parseFloat(monthlyLimit || '0');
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
      subtitle="Group spending or income categories and optionally set a monthly budget limit"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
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
                  ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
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
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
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
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  max={LIMITS.AMOUNT_MAX}
                  value={monthlyLimit}
                  onChange={(e) => setMonthlyLimit(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] pl-9 pr-3 text-sm tabular-nums text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
                />
              </div>
            </div>
          )}
        </div>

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

        {error && (
          <p className="rounded-xl bg-[#FCEEEF] dark:bg-[#32171D] px-3.5 py-2.5 text-xs font-medium text-[#C84050] dark:text-[#F87D8A]">
            {error}
          </p>
        )}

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
            {saving ? 'Saving…' : editing ? 'Save Category' : 'Create Category'}
          </button>
        </div>
      </form>
    </SheetModal>
  );
};
