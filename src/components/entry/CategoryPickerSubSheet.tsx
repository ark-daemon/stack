import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Plus, Search, X } from 'lucide-react';
import {
  type CategoryGroup,
  type CustomCategoryEntry,
  EXPENSE_CATEGORY_GROUPS,
  INCOME_CATEGORY_GROUPS,
  loadCustomCategories,
  saveCustomCategory,
} from '../../domain/entryConfig';
import { cn } from '../../lib/utils';

interface CategoryPickerSubSheetProps {
  isOpen: boolean;
  txType: 'expense' | 'income' | 'transfer';
  selectedCategory: string;
  onSelect: (category: string) => void;
  onClose: () => void;
}

export const CategoryPickerSubSheet: React.FC<CategoryPickerSubSheetProps> = ({
  isOpen,
  txType,
  selectedCategory,
  onSelect,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [customCategories, setCustomCategories] = useState<CustomCategoryEntry[]>([]);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [isAddingCustom, setIsAddingCustom] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setIsAddingCustom(false);
      setNewCategoryName('');
      void loadCustomCategories().then(setCustomCategories);
    }
  }, [isOpen]);

  const effectiveType: 'expense' | 'income' =
    txType === 'income' ? 'income' : 'expense';

  const groups: CategoryGroup[] = useMemo(() => {
    const base =
      effectiveType === 'income'
        ? INCOME_CATEGORY_GROUPS
        : EXPENSE_CATEGORY_GROUPS;

    const customForType = customCategories
      .filter((c) => c.type === effectiveType)
      .map((c) => ({ name: c.name, emoji: '🏷️' }));

    const allGroups =
      customForType.length > 0
        ? [
            ...base,
            { id: 'custom', title: 'CUSTOM', emoji: '✨', items: customForType },
          ]
        : base;

    const q = search.trim().toLowerCase();
    if (!q) return allGroups;

    return allGroups
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => item.name.toLowerCase().includes(q)),
      }))
      .filter((g) => g.items.length > 0);
  }, [effectiveType, customCategories, search]);

  if (!isOpen) return null;

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategoryName.trim();
    if (!clean) return;
    const updated = await saveCustomCategory(clean, effectiveType);
    setCustomCategories(updated);
    onSelect(clean);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 emil-modal-backdrop"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose category"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[84dvh] flex flex-col rounded-t-[28px] sm:rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-2xl emil-sub-sheet overflow-hidden"
      >
        {/* Top handle & Header */}
        <div className="px-5 pt-3 pb-3 border-b border-[var(--border-subtle)]/70 shrink-0">
          <div className="w-10 h-1 rounded-full bg-neutral-400/40 dark:bg-white/25 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between">
            <button
              type="button"
              aria-label="Close category picker"
              onClick={onClose}
              className="size-10 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] touch-manipulation active:scale-[0.95]"
            >
              <X className="size-4.5" />
            </button>

            <h3 className="font-headline text-base font-bold text-[var(--text-primary)]">
              Categories
            </h3>

            <button
              type="button"
              aria-label="Add custom category"
              onClick={() => setIsAddingCustom((v) => !v)}
              className="size-10 rounded-full bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] touch-manipulation active:scale-[0.95]"
              title="Add custom category"
            >
              <Plus className="size-4.5" />
            </button>
          </div>

          {isAddingCustom && (
            <form onSubmit={handleCreateCustom} className="mt-3 flex gap-2">
              <input
                type="text"
                autoFocus
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="New category name (e.g. Pets)"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--bg-base)] border border-[var(--border-subtle)] text-[16px] sm:text-xs text-[var(--text-primary)] focus:outline-none focus:border-[#007AFF]"
              />
              <button
                type="submit"
                disabled={!newCategoryName.trim()}
                className="px-3.5 py-2 rounded-xl bg-[#007AFF] dark:bg-[#0A84FF] text-white text-xs font-semibold disabled:opacity-40 touch-manipulation active:scale-[0.96]"
              >
                Add
              </button>
            </form>
          )}
        </div>

        {/* Scrollable Grouped Category List */}
        <div className="flex-1 overflow-y-auto sheet-content px-5 py-3 space-y-4">
          {groups.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              No matching category. Tap + above to create “{search}”.
            </div>
          ) : (
            groups.map((group) => {
              const isCollapsed = collapsedGroups[group.id] && !search.trim();
              return (
                <div key={group.id} className="space-y-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedGroups((prev) => ({
                        ...prev,
                        [group.id]: !prev[group.id],
                      }))
                    }
                    className="w-full flex items-center justify-between text-[11px] font-semibold tracking-wider text-[var(--text-muted)] px-1 py-1 touch-manipulation"
                  >
                    <span className="flex items-center gap-1.5">
                      <span>{group.emoji}</span>
                      <span>{group.title}</span>
                    </span>
                    {isCollapsed ? (
                      <ChevronDown className="size-3.5" />
                    ) : (
                      <ChevronUp className="size-3.5" />
                    )}
                  </button>

                  {!isCollapsed && (
                    <div className="space-y-1.5">
                      {group.items.map((item) => {
                        const active = selectedCategory === item.name;
                        return (
                          <button
                            key={item.name}
                            type="button"
                            onClick={() => {
                              onSelect(item.name);
                              onClose();
                            }}
                            className={cn(
                              'w-full min-h-[46px] px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2 text-left touch-manipulation transition-transform duration-140 active:scale-[0.98]',
                              active
                                ? 'bg-[#007AFF]/12 dark:bg-[#0A84FF]/16 border-[#007AFF]/40 text-[#007AFF] dark:text-[#0A84FF]'
                                : 'bg-[var(--bg-elevated)]/70 hover:bg-[var(--bg-elevated)] border-[var(--border-subtle)]/70 text-[var(--text-primary)]'
                            )}
                          >
                            <span className="flex items-center gap-2.5 text-sm font-medium min-w-0 truncate">
                              <span className="text-base shrink-0">
                                {item.emoji}
                              </span>
                              <span className="truncate">{item.name}</span>
                            </span>
                            {active && (
                              <span className="size-5 rounded-full bg-[#007AFF] dark:bg-[#0A84FF] text-white flex items-center justify-center shrink-0">
                                <Check className="size-3 stroke-[2.75]" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Thumb-Zone Bottom Search Bar */}
        <div className="px-5 pt-2.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[var(--border-subtle)]/70 bg-[var(--bg-surface)] shrink-0">
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] focus-within:border-[#007AFF] dark:focus-within:border-[#0A84FF]">
            <Search className="size-4 text-[var(--text-muted)] shrink-0" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories"
              className="w-full min-w-0 bg-transparent text-[16px] sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
