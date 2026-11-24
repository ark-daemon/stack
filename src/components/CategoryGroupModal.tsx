import React, {useEffect, useState} from 'react';
import {Trash2} from 'lucide-react';
import {useFinance} from '../context/FinanceContext';
import {
  CATEGORY_COLOR_META,
  LIMITS,
  type CategoryColor,
  type CategoryGroup,
  type CategoryIconKey,
} from '../types/finance';
import {CATEGORY_ICON_OPTIONS, CategoryIcon} from './CategoryIcon';
import {SheetModal} from './SheetModal';

interface CategoryGroupModalProps {
  open: boolean;
  editing?: CategoryGroup | null;
  onClose: () => void;
}

const COLOR_KEYS = Object.keys(CATEGORY_COLOR_META) as CategoryColor[];

export const CategoryGroupModal: React.FC<CategoryGroupModalProps> = ({
  open,
  editing,
  onClose,
}) => {
  const {saveCategoryGroup, deleteCategoryGroup} = useFinance();

  const [name, setName] = useState('');
  const [groupType, setGroupType] = useState<'expense' | 'income'>('expense');
  const [color, setColor] = useState<CategoryColor>('sage');
  const [icon, setIcon] = useState<CategoryIconKey>('layers');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setName(editing.name);
      setGroupType(editing.groupType);
      setColor(editing.color);
      setIcon(editing.icon);
    } else {
      setName('');
      setGroupType('expense');
      setColor('sage');
      setIcon('layers');
    }
  }, [open, editing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a group name.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await saveCategoryGroup(
        {
          name: name.trim(),
          groupType,
          color,
          icon,
          sortOrder: editing?.sortOrder,
        },
        editing?.id
      );
      onClose();
    } catch {
      setError('Could not save category group.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      await deleteCategoryGroup(editing.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit Category Group' : 'New Category Group'}
      subtitle="Organize your income and spending categories into clean sections"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl surface-recessed p-1">
          {(['expense', 'income'] as const).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setGroupType(opt)}
              className={`min-h-[40px] rounded-xl text-sm font-medium transition ${
                groupType === opt
                  ? 'bg-white dark:bg-[#262338] text-[#111820] dark:text-[#F1F5F9] shadow-xs'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              {opt === 'expense' ? 'Expense Group' : 'Income Group'}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-1.5">
            Group Name
          </label>
          <input
            type="text"
            required
            maxLength={LIMITS.CATEGORY_NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Essentials, Food & Drinks, Subscriptions"
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-[#262338] bg-[#F8F7FC] dark:bg-[#0F0D18] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] focus:border-[#5B3FD1] focus:outline-none focus:ring-2 focus:ring-[#5B3FD1]/20 transition"
          />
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
                  aria-label={meta.label}
                  className={`flex h-9 w-9 items-center justify-center rounded-2xl transition ${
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

        <div>
          <label className="block text-xs font-medium text-[#4E5D6C] dark:text-[#9AA8B6] mb-2">
            Icon
          </label>
          <div className="grid grid-cols-6 gap-2">
            {CATEGORY_ICON_OPTIONS.map((opt) => {
              const active = icon === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setIcon(opt.key)}
                  title={opt.label}
                  aria-label={opt.label}
                  className={`flex min-h-[42px] items-center justify-center rounded-2xl border transition ${
                    active
                      ? 'border-[#5B3FD1] bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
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
            {saving ? 'Saving…' : editing ? 'Save Group' : 'Create Group'}
          </button>
        </div>
      </form>
    </SheetModal>
  );
};
