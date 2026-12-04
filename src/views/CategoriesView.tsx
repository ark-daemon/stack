import React, {useMemo, useState} from 'react';
import {ChevronDown, FolderPlus, Pencil, Plus, Sparkles} from '../components/icons';
import {CategoryGroupModal} from '../components/CategoryGroupModal';
import {CategoryIcon} from '../components/CategoryIcon';
import {CategoryModal} from '../components/CategoryModal';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {isExcludedFromCashflow} from '../lib/financeMetrics';
import {formatCurrency, getCurrentMonthKey} from '../lib/format';
import {
  CATEGORY_COLOR_META,
  type BudgetCategory,
  type CategoryGroup,
} from '../types/finance';

export const CategoriesView: React.FC = () => {
  const {
    categoryGroups,
    categories,
    transactions,
    currency,
    privacyMode,
    convertToBase,
    seedStarterCategories,
  } = useFinance();
  const {showToast} = useToast();
  const [seedingStarter, setSeedingStarter] = useState(false);

  const handleLoadStarterCategories = async () => {
    if (seedingStarter) return;
    setSeedingStarter(true);
    try {
      const {addedGroups, addedCategories} = await seedStarterCategories();
      if (addedGroups === 0 && addedCategories === 0) {
        showToast('All starter categories are already in your workspace.');
      } else {
        showToast(
          `Loaded ${addedGroups} ${addedGroups === 1 ? 'group' : 'groups'} and ${addedCategories} starter ${addedCategories === 1 ? 'category' : 'categories'}.`,
          {tone: 'success'}
        );
      }
    } finally {
      setSeedingStarter(false);
    }
  };

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<CategoryGroup | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<BudgetCategory | null>(null);
  const [defaultGroupId, setDefaultGroupId] = useState<string | undefined>(undefined);
  const [defaultCatType, setDefaultCatType] = useState<'expense' | 'income'>('expense');

  const currentMonth = getCurrentMonthKey();

  const spentThisMonthByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.monthKey !== currentMonth || isExcludedFromCashflow(tx)) continue;
      const amt = convertToBase(tx.amount, tx.currency ?? currency);
      map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + amt);
    }
    return map;
  }, [transactions, currentMonth, convertToBase, currency]);

  const groupedSections = useMemo(() => {
    const groupIds = new Set(categoryGroups.map((g) => g.id));
    const sections = categoryGroups
      .filter((g) => typeFilter === 'all' || g.groupType === typeFilter)
      .map((group) => ({
        group,
        items: categories.filter((c) => c.groupId === group.id),
      }));

    const ungrouped = categories.filter((c) => {
      if (c.groupId && groupIds.has(c.groupId)) return false;
      if (typeFilter === 'all') return true;
      return (c.categoryType ?? 'expense') === typeFilter;
    });
    return {sections, ungrouped};
  }, [categoryGroups, categories, typeFilter]);

  const toggleCollapse = (key: string) => {
    setCollapsed((prev) => ({...prev, [key]: !prev[key]}));
  };

  const renderCategoryRow = (cat: BudgetCategory, nested = false) => {
    const tone = CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.sage;
    const spent = spentThisMonthByCategory.get(cat.id) ?? 0;
    const isIncome = cat.categoryType === 'income';

    return (
      <button
        key={cat.id}
        type="button"
        onClick={() => {
          setEditingCat(cat);
          setDefaultGroupId(cat.groupId);
          setDefaultCatType(cat.categoryType ?? 'expense');
          setCatModalOpen(true);
        }}
        className={`relative flex w-full items-center justify-between gap-2.5 ${
          nested ? 'pl-8 sm:pl-10 pr-3.5 sm:pr-5 py-2.5 min-h-[48px]' : 'px-3.5 sm:px-5 py-2.5 min-h-[50px]'
        } text-left hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] active:bg-[#F1F0F6] dark:active:bg-[#242038] transition`}
      >
        {nested && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-4 sm:left-5 top-0 bottom-0 w-px bg-[#D7D2EE] dark:bg-[#2E2750]"
          >
            <span className="absolute top-1/2 left-0 w-2.5 h-px bg-[#D7D2EE] dark:bg-[#2E2750]" />
          </span>
        )}
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone.bg} ${tone.text}`}
          >
            <CategoryIcon icon={cat.icon} className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <p
              dir="auto"
              title={cat.name}
              className="truncate text-[13px] sm:text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
            >
              {cat.name}
            </p>
            <p
              title={
                isIncome
                  ? 'Income subcategory'
                  : cat.monthlyLimit > 0
                    ? `Limit ${formatCurrency(cat.monthlyLimit, currency, {masked: privacyMode})}/mo`
                    : 'No monthly limit'
              }
              className={`text-[11px] ${
                !isIncome && cat.monthlyLimit > 0 ? 'tabular-nums' : ''
              } text-[#738291] dark:text-[#6E7E8F]`}
            >
              {isIncome ? (
                'Income'
              ) : cat.monthlyLimit > 0 ? (
                <>
                  Limit{' '}
                  {formatCurrency(cat.monthlyLimit, currency, {
                    compact: cat.monthlyLimit >= 100_000,
                    masked: privacyMode,
                  })}
                  /mo
                </>
              ) : (
                'No limit'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {spent > 0 && (
            <span className="text-xs font-semibold tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
              {formatCurrency(spent, currency, {masked: privacyMode})}
            </span>
          )}
          <Pencil className="h-3.5 w-3.5 text-[#738291] dark:text-[#6E7E8F]" />
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="hidden lg:block text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[#111820] dark:text-[#F1F5F9]">
            Categories
          </h1>
          <p className="lg:mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Organize income and spending into collapsible groups synced with your budget
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          {categories.length < 15 && (
            <button
              type="button"
              disabled={seedingStarter}
              onClick={() => void handleLoadStarterCategories()}
              className="surface-card inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 sm:px-3.5 text-xs font-medium whitespace-nowrap text-brand-ink hover:bg-[#E6E6FA]/60 dark:hover:bg-[#21203B] disabled:opacity-60 transition"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              {seedingStarter ? 'Loading…' : 'Starter Pack'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingGroup(null);
              setGroupModalOpen(true);
            }}
            className="surface-card flex-1 sm:flex-initial inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 sm:px-4 text-xs sm:text-sm font-medium whitespace-nowrap text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] transition"
          >
            <FolderPlus className="h-4 w-4 shrink-0" />
            Add Group
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingCat(null);
              setDefaultGroupId(categoryGroups[0]?.id);
              setDefaultCatType('expense');
              setCatModalOpen(true);
            }}
            className="btn-primary flex-1 sm:flex-initial inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-3 sm:px-4 text-xs sm:text-sm font-medium whitespace-nowrap transition"
          >
            <Plus className="h-4 w-4 shrink-0" />
            Add Category
          </button>
        </div>
      </div>

      {/* Expense / Income Filter Tabs */}
      <div className="surface-card grid grid-cols-3 sm:inline-flex rounded-2xl p-1">
        {(
          [
            {id: 'all', label: 'All'},
            {id: 'expense', label: 'Expense'},
            {id: 'income', label: 'Income'},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTypeFilter(tab.id)}
            className={`min-h-[34px] rounded-xl px-3.5 text-xs font-semibold transition ${
              typeFilter === tab.id
                ? 'bg-primary text-primary-foreground'
                : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Collapsible Groups / Empty State */}
      {groupedSections.sections.length === 0 && groupedSections.ungrouped.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
            <FolderPlus className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            No categories or groups yet
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Create collapsible category groups for Living Expenses, Bills, or Income to track monthly budgets.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={seedingStarter}
              onClick={() => void handleLoadStarterCategories()}
              className="btn-primary inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium transition whitespace-nowrap disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              {seedingStarter ? 'Loading Starter Pack…' : 'Load Starter Categories'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingGroup(null);
                setGroupModalOpen(true);
              }}
              className="surface-card inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] transition whitespace-nowrap"
            >
              <FolderPlus className="h-4 w-4" />
              Add Group
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingCat(null);
                setDefaultGroupId(undefined);
                setDefaultCatType('expense');
                setCatModalOpen(true);
              }}
              className="surface-card inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium text-[#111820] dark:text-[#F1F5F9] hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] transition whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Category
            </button>
          </div>
        </div>
      ) : (
      <div className="space-y-4">
        {groupedSections.sections.map(({group, items}) => {
          const isCollapsed = Boolean(collapsed[group.id]);
          const tone = CATEGORY_COLOR_META[group.color] ?? CATEGORY_COLOR_META.sage;
          const totalLimit = items.reduce((s, c) => s + (c.monthlyLimit || 0), 0);

          return (
            <section
              key={group.id}
              className="surface-card rounded-2xl sm:rounded-[28px] overflow-hidden"
            >
              <div className="flex items-center justify-between gap-2 px-3.5 sm:px-5 py-2.5 bg-[#EFEBFD]/60 dark:bg-[#1E1838] border-b border-brand-ink/[0.12] dark:border-brand-ink/[0.2]">
                <button
                  type="button"
                  onClick={() => toggleCollapse(group.id)}
                  aria-expanded={!isCollapsed}
                  className="no-press flex flex-1 items-center gap-2.5 min-w-0 min-h-[38px] text-left"
                >
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-brand-ink transition-transform duration-200 ${
                      isCollapsed ? '-rotate-90' : ''
                    }`}
                  />
                  <span
                    className={`icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone.bg} ${tone.text}`}
                  >
                    <CategoryIcon icon={group.icon} className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span
                      dir="auto"
                      title={group.name}
                      className="block truncate text-sm font-bold text-[#111820] dark:text-[#F1F5F9]"
                    >
                      {group.name}
                    </span>
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-brand-ink/80">
                      Group · {items.length} {items.length === 1 ? 'subcategory' : 'subcategories'}
                    </span>
                  </span>
                </button>

                <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                  {group.groupType === 'expense' && totalLimit > 0 && (
                    <span className="text-[11px] sm:text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F] mr-1">
                      <span className="sm:hidden">
                        {formatCurrency(totalLimit, currency, {compact: true, masked: privacyMode})}/mo
                      </span>
                      <span className="hidden sm:inline">
                        {formatCurrency(totalLimit, currency, {masked: privacyMode})}/mo
                      </span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCat(null);
                      setDefaultGroupId(group.id);
                      setDefaultCatType(group.groupType);
                      setCatModalOpen(true);
                    }}
                    title="Add category to group"
                    aria-label={`Add category to ${group.name}`}
                    className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[#1C192B] transition"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingGroup(group);
                      setGroupModalOpen(true);
                    }}
                    title="Edit group"
                    aria-label={`Edit ${group.name}`}
                    className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-white dark:hover:bg-[#1C192B] transition"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {!isCollapsed && (
                <div className="animate-origin-top-left divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.05]">
                  {items.length === 0 ? (
                    <div className="pl-9 pr-5 py-3 text-xs text-[#738291] dark:text-[#6E7E8F]">
                      No subcategories yet. Tap + to add one.
                    </div>
                  ) : (
                    items.map((cat) => renderCategoryRow(cat, true))
                  )}
                </div>
              )}
            </section>
          );
        })}

        {groupedSections.ungrouped.length > 0 && (
          <section className="surface-card rounded-[28px] overflow-hidden">
            <button
              type="button"
              onClick={() => toggleCollapse('__ungrouped__')}
              aria-expanded={!collapsed['__ungrouped__']}
              className="no-press flex w-full items-center justify-between px-5 py-3.5 bg-[#F8F7FC] dark:bg-[#0F0D18] border-b border-[#111820]/[0.06] dark:border-white/[0.06] text-left"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#738291] dark:text-[#6E7E8F] transition-transform duration-200 ${
                    collapsed['__ungrouped__'] ? '-rotate-90' : ''
                  }`}
                />
                <span className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  Other Categories
                </span>
                <span className="shrink-0 text-xs tabular-nums text-[#738291] dark:text-[#6E7E8F]">
                  · {groupedSections.ungrouped.length}
                </span>
              </div>
            </button>
            {!collapsed['__ungrouped__'] && (
              <div className="animate-origin-top-left list-inset-compact">
                {groupedSections.ungrouped.map((cat) => renderCategoryRow(cat, false))}
              </div>
            )}
          </section>
        )}
      </div>
      )}

      <CategoryGroupModal
        open={groupModalOpen}
        editing={editingGroup}
        onClose={() => {
          setGroupModalOpen(false);
          setEditingGroup(null);
        }}
      />

      <CategoryModal
        open={catModalOpen}
        editing={editingCat}
        defaultGroupId={defaultGroupId}
        defaultCategoryType={defaultCatType}
        onClose={() => {
          setCatModalOpen(false);
          setEditingCat(null);
        }}
      />
    </div>
  );
};
