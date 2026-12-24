import React, {useEffect, useMemo, useRef, useState} from 'react';
import {Plus, Search, X} from './icons';
import {CategoryIcon} from './CategoryIcon';
import {SheetModal} from './SheetModal';
import {formatCurrency} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  CATEGORY_COLOR_META,
  LIMITS,
  type BudgetCategory,
  type CategoryGroup,
  type CurrencyCode,
  type TransactionType,
} from '../types/finance';

interface CategoryPickerSheetProps {
  open: boolean;
  effectiveType: TransactionType;
  categories: BudgetCategory[];
  expenseCategories: BudgetCategory[];
  incomeCategories: BudgetCategory[];
  categoryGroups: CategoryGroup[];
  selectedCategoryId?: string | null;
  monthlySpendByCategory?: Map<string, number>;
  currency: CurrencyCode;
  privacyMode: boolean;
  onSelect: (categoryId: string) => void;
  onCreateCategory?: (name: string) => Promise<void> | void;
  onClose: () => void;
}

export const CategoryPickerSheet: React.FC<CategoryPickerSheetProps> = ({
  open,
  effectiveType,
  expenseCategories,
  incomeCategories,
  categoryGroups,
  selectedCategoryId,
  monthlySpendByCategory,
  currency,
  privacyMode,
  onSelect,
  onCreateCategory,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [showInlineNew, setShowInlineNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setShowInlineNew(false);
    setNewName('');
    const isFinePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (isFinePointer) {
      const t = window.setTimeout(() => searchInputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const groupedSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sortCats = (cats: BudgetCategory[]) =>
      [...cats].sort(
        (a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999) || a.name.localeCompare(b.name)
      );
    const orderedGroups = [...categoryGroups].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
    );
    const prioritizedGroups =
      effectiveType === 'income'
        ? [
            ...orderedGroups.filter((g) => g.groupType === 'income'),
            ...orderedGroups.filter((g) => g.groupType !== 'income'),
          ]
        : [
            ...orderedGroups.filter((g) => g.groupType !== 'income'),
            ...orderedGroups.filter((g) => g.groupType === 'income'),
          ];

    const pool = (
      effectiveType === 'income'
        ? [...incomeCategories, ...expenseCategories]
        : [...expenseCategories, ...incomeCategories]
    ).filter((c) => !q || c.name.toLowerCase().includes(q));

    const sections: {label: string; items: BudgetCategory[]}[] = [];
    const placedIds = new Set<string>();

    for (const grp of prioritizedGroups) {
      const items = sortCats(pool.filter((c) => c.groupId === grp.id));
      if (items.length === 0) continue;
      items.forEach((c) => placedIds.add(c.id));
      sections.push({label: grp.name, items});
    }

    const ungrouped = sortCats(pool.filter((c) => !placedIds.has(c.id)));
    if (ungrouped.length > 0) {
      sections.push({
        label: effectiveType === 'income' ? 'Income' : 'Other Categories',
        items: ungrouped,
      });
    }
    return sections;
  }, [search, effectiveType, expenseCategories, incomeCategories, categoryGroups]);

  const handleCreate = async () => {
    const clean = newName.trim();
    if (!clean || !onCreateCategory || creating) return;
    setCreating(true);
    try {
      await onCreateCategory(clean);
      setNewName('');
      setShowInlineNew(false);
      onClose();
    } finally {
      setCreating(false);
    }
  };

  return (
    <SheetModal
      open={open}
      title="Select category"
      subtitle="Pick a category for this entry."
      zIndexClass="z-[60]"
      hideHeaderDivider
      maxWidthClass="sm:max-w-[460px] md:max-w-[460px] md:mx-auto"
      onClose={onClose}
      footer={
        <div className="space-y-2">
          {onCreateCategory && (
            <div>
              {showInlineNew ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={LIMITS.CATEGORY_NAME_MAX}
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleCreate();
                      }
                    }}
                    placeholder="New category name"
                    className="flex-1 min-h-[40px] rounded-xl border border-[#E2E0EC] dark:border-white/[0.10] bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-3 text-xs text-[#111820] dark:text-[#F2F2F3] focus:border-brand-ink focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!newName.trim() || creating}
                    onClick={() => void handleCreate()}
                    className="btn-primary h-10 rounded-xl px-3.5 text-xs font-semibold disabled:opacity-45"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('selection');
                    setShowInlineNew(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-1 py-1 text-xs font-semibold text-brand-ink hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>New category</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onClose();
            }}
            className="w-full min-h-[44px] rounded-2xl border border-[#E2E0EC] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-sm font-semibold text-[#4E5D6C] dark:text-[#B3B3B8] hover:text-[#111820] dark:hover:text-[#F2F2F3] transition-colors"
          >
            Cancel
          </button>
        </div>
      }
    >
      <div data-category-picker-sheet className="flex flex-col min-h-[300px] gap-2.5">
        {/* Compact category rows */}
        {groupedSections.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#738291] dark:text-[#8E8F94]">
            No categories match "{search}".
          </p>
        ) : (
          <div className="space-y-3 pb-2">
            {groupedSections.map((section) => (
              <div key={section.label} className="space-y-1">
                <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#8E8F94]">
                  {section.label}
                </p>
                <div className="space-y-1">
                  {section.items.map((cat) => {
                    const selected = cat.id === selectedCategoryId;
                    const tone = CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.sage;
                    const hasBudget = cat.categoryType !== 'income' && cat.monthlyLimit > 0;
                    const spent = monthlySpendByCategory?.get(cat.id) ?? 0;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        data-category-picker-row={cat.id}
                        aria-pressed={selected}
                        onClick={() => {
                          triggerHaptic('selection');
                          onSelect(cat.id);
                          onClose();
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                          selected
                            ? 'border-brand-ink bg-accent/55 dark:bg-[#23203A] ring-1 ring-brand-ink/20'
                            : 'border-[#E2E0EC]/80 dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#232426] hover:border-brand-ink/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] ${tone.bg} ${tone.text}`}
                          >
                            <CategoryIcon icon={cat.icon} className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                            <p className="truncate text-[13.5px] font-semibold text-[#111820] dark:text-[#F2F2F3]">
                              {cat.name}
                            </p>
                            {hasBudget && (
                              <p className="shrink-0 text-[11px] tabular-nums text-[#738291] dark:text-[#8E8F94]">
                                {formatCurrency(spent, currency, {masked: privacyMode, whole: true})}
                                {' / '}
                                {formatCurrency(cat.monthlyLimit, currency, {
                                  masked: privacyMode,
                                  whole: true,
                                })}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Crisp radio indicator */}
                        <span
                          aria-hidden="true"
                          className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                            selected
                              ? 'border-brand-ink bg-primary'
                              : 'border-[#C7C2DE] dark:border-white/[0.20] bg-transparent'
                          }`}
                        >
                          {selected && (
                            <span className="h-1.5 w-1.5 rounded-full bg-primary-foreground" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Bottom-pinned floating search pill (always reachable while scrolling, iOS 26 / Cash Captain style) */}
        <div className="sheet-bottom-search">
          <div className="flex items-center gap-2 rounded-full border border-[#E2E0EC] dark:border-white/[0.12] bg-white/95 dark:bg-[#232426]/95 px-3.5 py-2.5 shadow-sm focus-within:border-brand-ink focus-within:ring-2 focus-within:ring-brand-ink/20 transition">
            <Search className="h-4 w-4 shrink-0 text-[#738291] dark:text-[#8E8F94]" />
            <input
              ref={searchInputRef}
              type="text"
              enterKeyHint="search"
              autoCorrect="off"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories"
              aria-label="Search categories"
              className="focus-ring-none w-full bg-transparent text-sm text-[#111820] dark:text-[#F2F2F3] placeholder:text-[#738291] dark:placeholder:text-[#8E8F94] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear category search"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#738291] hover:text-[#111820] dark:hover:text-[#F2F2F3]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </SheetModal>
  );
};
