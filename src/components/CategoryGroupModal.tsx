import React, {useEffect, useState} from 'react';
import {Trash2} from './icons';
import {useFinance} from '../context/FinanceContext';
import {
  ACCENT_TONE_PICKER_KEYS,
  CATEGORY_COLOR_META,
  LIMITS,
  type CategoryColor,
  type CategoryGroup,
  type CategoryIconKey,
} from '../types/finance';
import {IconPicker} from './IconPicker';
import {SheetModal} from './SheetModal';

interface CategoryGroupModalProps {
  open: boolean;
  editing?: CategoryGroup | null;
  onClose: () => void;
}

const COLOR_KEYS = ACCENT_TONE_PICKER_KEYS;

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
                  ? 'seg-pill-active'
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
            placeholder="e.g. Essentials or Dining"
            className="w-full min-h-[46px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-sm text-[#111820] dark:text-[#F1F5F9] placeholder:text-[#738291] dark:placeholder:text-[#8E8E9A] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20 transition"
          />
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
