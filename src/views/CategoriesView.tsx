import React, {useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  FolderPlus,
  GripVertical,
  Pencil,
  Plus,
  Sparkles,
} from '../components/icons';
import {CategoryGroupModal} from '../components/CategoryGroupModal';
import {CategoryIcon} from '../components/CategoryIcon';
import {CategoryModal} from '../components/CategoryModal';
import {MoneyText} from '../components/MoneyText';
import {Tooltip} from '../components/Tooltip';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {isExcludedFromCashflow} from '../lib/financeMetrics';
import {resolveTransactionBaseAmount} from '../lib/ledgerEngine';
import {formatCurrency, getCurrentMonthKey} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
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
    fxRates,
    seedStarterCategories,
    reorderCategoryGroups,
    reorderCategories,
  } = useFinance();
  const [seedingStarter, setSeedingStarter] = useState(false);

  // Default collapsed: empty map means every parent group starts collapsed
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [typeFilter, setTypeFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<CategoryGroup | null>(null);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<BudgetCategory | null>(null);
  const [defaultGroupId, setDefaultGroupId] = useState<string | undefined>(undefined);
  const [defaultCatType, setDefaultCatType] = useState<'expense' | 'income'>('expense');

  // Drag state for groups & subcategories
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
  const [draggingCat, setDraggingCat] = useState<{id: string; groupId: string} | null>(null);
  const [dragOverCatId, setDragOverCatId] = useState<string | null>(null);
  const touchDragRef = useRef<{
    kind: 'group' | 'cat';
    id: string;
    groupId?: string;
    startY: number;
  } | null>(null);

  const currentMonth = getCurrentMonthKey();

  const handleLoadStarterCategories = async () => {
    if (seedingStarter) return;
    setSeedingStarter(true);
    try {
      const {addedGroups, addedCategories} = await seedStarterCategories();
      if (addedGroups === 0 && addedCategories === 0) {
        toast('All starter categories are already in your workspace.');
      } else {
        toast.success(
          `Loaded ${addedGroups} ${addedGroups === 1 ? 'group' : 'groups'} and ${addedCategories} starter ${addedCategories === 1 ? 'category' : 'categories'}.`
        );
      }
    } finally {
      setSeedingStarter(false);
    }
  };

  const {spentThisMonthByCategory, countThisMonthByCategory} = useMemo(() => {
    const map = new Map<string, number>();
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.monthKey !== currentMonth || isExcludedFromCashflow(tx)) continue;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + amt);
      counts.set(tx.categoryId, (counts.get(tx.categoryId) ?? 0) + 1);
    }
    return {spentThisMonthByCategory: map, countThisMonthByCategory: counts};
  }, [transactions, currentMonth, fxRates, currency]);

  const orderedAllGroups = useMemo(
    () =>
      [...categoryGroups].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
      ),
    [categoryGroups]
  );

  const orderedAllCategories = useMemo(
    () =>
      [...categories].sort(
        (a, b) => (a.sortOrder ?? 9999) - (b.sortOrder ?? 9999) || a.name.localeCompare(b.name)
      ),
    [categories]
  );

  const groupedSections = useMemo(() => {
    const groupIds = new Set(orderedAllGroups.map((g) => g.id));
    const sections = orderedAllGroups
      .filter((g) => typeFilter === 'all' || g.groupType === typeFilter)
      .map((group) => ({
        group,
        items: orderedAllCategories.filter((c) => c.groupId === group.id),
      }));

    const ungrouped = orderedAllCategories.filter((c) => {
      if (c.groupId && groupIds.has(c.groupId)) return false;
      if (typeFilter === 'all') return true;
      return (c.categoryType ?? 'expense') === typeFilter;
    });
    return {sections, ungrouped};
  }, [orderedAllGroups, orderedAllCategories, typeFilter]);

  const collapsibleKeys = useMemo(() => {
    const keys = groupedSections.sections.map((s) => s.group.id);
    if (groupedSections.ungrouped.length > 0) keys.push('__ungrouped__');
    return keys;
  }, [groupedSections]);

  const anyExpanded = collapsibleKeys.some((k) => Boolean(expandedGroups[k]));

  const toggleExpand = (key: string) => {
    triggerHaptic('selection');
    setExpandedGroups((prev) => ({...prev, [key]: !prev[key]}));
  };

  const handleToggleExpandAll = () => {
    triggerHaptic('selection');
    if (anyExpanded) {
      setExpandedGroups({});
    } else {
      const next: Record<string, boolean> = {};
      collapsibleKeys.forEach((k) => {
        next[k] = true;
      });
      setExpandedGroups(next);
    }
  };

  // Reorder parent groups (supports both drag-and-drop and up/down buttons)
  const commitGroupMove = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    const allIds = orderedAllGroups.map((g) => g.id);
    const fromIdx = allIds.indexOf(sourceId);
    const toIdx = allIds.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    triggerHaptic('selection');
    const next = [...allIds];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    void reorderCategoryGroups(next);
  };

  const moveGroupByOffset = (groupId: string, delta: -1 | 1) => {
    const visibleIds = groupedSections.sections.map((s) => s.group.id);
    const idx = visibleIds.indexOf(groupId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= visibleIds.length) return;
    commitGroupMove(groupId, visibleIds[targetIdx]);
  };

  // Reorder subcategories within a parent group (or ungrouped list)
  const commitCategoryMove = (sourceId: string, targetId: string, groupItems: BudgetCategory[]) => {
    if (sourceId === targetId) return;
    const subIds = groupItems.map((c) => c.id);
    const fromSub = subIds.indexOf(sourceId);
    const toSub = subIds.indexOf(targetId);
    if (fromSub < 0 || toSub < 0 || fromSub === toSub) return;
    triggerHaptic('selection');

    const reorderedSub = [...subIds];
    const [moved] = reorderedSub.splice(fromSub, 1);
    reorderedSub.splice(toSub, 0, moved);

    // Map reordered subset back into global ordered category list
    const subSet = new Set(subIds);
    let cursor = 0;
    const globalNext = orderedAllCategories.map((cat) => {
      if (!subSet.has(cat.id)) return cat.id;
      const nextId = reorderedSub[cursor];
      cursor += 1;
      return nextId;
    });
    void reorderCategories(globalNext);
  };

  const moveCategoryByOffset = (
    catId: string,
    delta: -1 | 1,
    groupItems: BudgetCategory[]
  ) => {
    const idx = groupItems.findIndex((c) => c.id === catId);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= groupItems.length) return;
    commitCategoryMove(catId, groupItems[targetIdx].id, groupItems);
  };

  const touchMoveRafRef = useRef<number | null>(null);
  const lastTouchPointRef = useRef<{x: number; y: number} | null>(null);

  // Touch drag support on grip handles (rAF-throttled + guarded setState)
  const handleTouchMoveOnPage = (e: React.TouchEvent) => {
    const active = touchDragRef.current;
    if (!active || e.touches.length === 0) return;
    const touch = e.touches[0];
    lastTouchPointRef.current = {x: touch.clientX, y: touch.clientY};
    if (touchMoveRafRef.current !== null) return;
    touchMoveRafRef.current = window.requestAnimationFrame(() => {
      touchMoveRafRef.current = null;
      const pt = lastTouchPointRef.current;
      const currentActive = touchDragRef.current;
      if (!pt || !currentActive) return;
      const el = document.elementFromPoint(pt.x, pt.y) as HTMLElement | null;
      if (!el) return;
      if (currentActive.kind === 'group') {
        const targetSec = el.closest<HTMLElement>('[data-category-group-id]');
        const tid = targetSec?.dataset.categoryGroupId;
        if (tid && tid !== currentActive.id) {
          setDragOverGroupId((prev) => (prev === tid ? prev : tid));
        }
      } else {
        const targetRow = el.closest<HTMLElement>('[data-category-row-id]');
        const tid = targetRow?.dataset.categoryRowId;
        const tGrp = targetRow?.dataset.categoryRowGroup;
        if (tid && tid !== currentActive.id && tGrp === currentActive.groupId) {
          setDragOverCatId((prev) => (prev === tid ? prev : tid));
        }
      }
    });
  };

  const handleTouchEndOnPage = () => {
    const active = touchDragRef.current;
    if (!active) return;
    if (active.kind === 'group' && dragOverGroupId && dragOverGroupId !== active.id) {
      commitGroupMove(active.id, dragOverGroupId);
    } else if (active.kind === 'cat' && dragOverCatId && dragOverCatId !== active.id) {
      const items =
        active.groupId === '__ungrouped__'
          ? groupedSections.ungrouped
          : groupedSections.sections.find((s) => s.group.id === active.groupId)?.items ?? [];
      commitCategoryMove(active.id, dragOverCatId, items);
    }
    touchDragRef.current = null;
    setDraggingGroupId(null);
    setDragOverGroupId(null);
    setDraggingCat(null);
    setDragOverCatId(null);
  };

  const renderCategoryRow = (
    cat: BudgetCategory,
    groupItems: BudgetCategory[],
    groupKey: string,
    index: number,
    nested = false
  ) => {
    const tone = CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.sage;
    const spent = spentThisMonthByCategory.get(cat.id) ?? 0;
    const txCount = countThisMonthByCategory.get(cat.id) ?? 0;
    const isIncome = cat.categoryType === 'income';
    const isDraggingThis = draggingCat?.id === cat.id;
    const isDragTarget =
      dragOverCatId === cat.id &&
      draggingCat?.groupId === groupKey &&
      draggingCat?.id !== cat.id;

    return (
      <div
        key={cat.id}
        data-category-row-id={cat.id}
        data-category-row-group={groupKey}
        draggable={groupItems.length > 1}
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', `cat:${cat.id}`);
          setDraggingCat({id: cat.id, groupId: groupKey});
        }}
        onDragOver={(e) => {
          if (!draggingCat || draggingCat.groupId !== groupKey) return;
          e.preventDefault();
          e.stopPropagation();
          if (draggingCat.id !== cat.id) setDragOverCatId(cat.id);
        }}
        onDragLeave={() => {
          if (dragOverCatId === cat.id) setDragOverCatId(null);
        }}
        onDrop={(e) => {
          if (!draggingCat || draggingCat.groupId !== groupKey) return;
          e.preventDefault();
          e.stopPropagation();
          commitCategoryMove(draggingCat.id, cat.id, groupItems);
          setDraggingCat(null);
          setDragOverCatId(null);
        }}
        onDragEnd={() => {
          setDraggingCat(null);
          setDragOverCatId(null);
        }}
        className={`group relative flex w-full items-center justify-between gap-2 ${
          nested ? 'pl-3 sm:pl-4 pr-3 sm:pr-4 py-2 min-h-[46px]' : 'px-3 sm:px-4 py-2 min-h-[48px]'
        } ${
          isDragTarget
            ? 'bg-accent/55 ring-1 ring-inset ring-brand-ink/40'
            : isDraggingThis
              ? 'opacity-45 bg-[#F8F7FC] dark:bg-[var(--surface-elevated)]'
              : 'hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {groupItems.length > 1 ? (
            <span
              role="button"
              tabIndex={0}
              aria-label={`Drag to reorder ${cat.name}`}
              title="Drag to reorder"
              onTouchStart={(e) => {
                e.stopPropagation();
                touchDragRef.current = {
                  kind: 'cat',
                  id: cat.id,
                  groupId: groupKey,
                  startY: e.touches[0]?.clientY ?? 0,
                };
                setDraggingCat({id: cat.id, groupId: groupKey});
              }}
              className="touch-none cursor-grab active:cursor-grabbing flex h-7 w-6 shrink-0 items-center justify-center rounded-lg text-[#9AA8B6] hover:text-brand-ink"
            >
              <GripVertical className="h-3.5 w-3.5" />
            </span>
          ) : (
            <span className="h-7 w-6 shrink-0" aria-hidden="true" />
          )}

          <button
            type="button"
            onClick={() => {
              setEditingCat(cat);
              setDefaultGroupId(cat.groupId);
              setDefaultCatType(cat.categoryType ?? 'expense');
              setCatModalOpen(true);
            }}
            className="flex flex-1 items-center gap-2.5 min-w-0 text-left"
          >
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
              <p className="text-[11px] tabular-nums text-[#738291] dark:text-[#9A9AA3]">
                {isIncome ? (
                  txCount > 0 ? `${txCount} ${txCount === 1 ? 'entry' : 'entries'} this month` : 'No entries this month'
                ) : cat.monthlyLimit > 0 ? (
                  <>
                    Limit{' '}
                    <MoneyText
                      value={formatCurrency(cat.monthlyLimit, currency, {
                        compact: cat.monthlyLimit >= 100_000,
                        masked: privacyMode,
                      })}
                      muteCents={false}
                    />
                    /mo
                  </>
                ) : txCount > 0 ? (
                  `${txCount} ${txCount === 1 ? 'entry' : 'entries'} this month`
                ) : (
                  'No limit'
                )}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {spent > 0 && (
            <span className="min-w-[84px] text-right text-xs font-medium tabular-nums text-[#4E5D6C] dark:text-[#C5C5CE] mr-1">
              <MoneyText value={formatCurrency(spent, currency, {masked: privacyMode})} muteCents={false} />
            </span>
          )}
          {groupItems.length > 1 && (
            <div className="flex items-center sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity duration-150">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => moveCategoryByOffset(cat.id, -1, groupItems)}
                aria-label={`Move ${cat.name} up`}
                className="flex h-6 w-6 items-center justify-center rounded-md text-[#738291] hover:bg-white dark:hover:bg-[#2A2B2E] hover:text-brand-ink disabled:opacity-25 transition"
              >
                <ArrowUp className="h-3 w-3" />
              </button>
              <button
                type="button"
                disabled={index === groupItems.length - 1}
                onClick={() => moveCategoryByOffset(cat.id, 1, groupItems)}
                aria-label={`Move ${cat.name} down`}
                className="flex h-6 w-6 items-center justify-center rounded-md text-[#738291] hover:bg-white dark:hover:bg-[#2A2B2E] hover:text-brand-ink disabled:opacity-25 transition"
              >
                <ArrowDown className="h-3 w-3" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingCat(cat);
              setDefaultGroupId(cat.groupId);
              setDefaultCatType(cat.categoryType ?? 'expense');
              setCatModalOpen(true);
            }}
            aria-label={`Edit ${cat.name}`}
            className="flex h-8 w-8 items-center justify-center rounded-xl text-[#738291] hover:bg-white dark:hover:bg-[#2A2B2E] hover:text-brand-ink transition"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div
      className="space-y-4"
      onTouchMove={handleTouchMoveOnPage}
      onTouchEnd={handleTouchEndOnPage}
      onTouchCancel={handleTouchEndOnPage}
    >
      {/* Header + Left-Aligned Filter Bar Directly Under Title & Subtitle */}
      <div className="space-y-2.5 sm:space-y-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
              Categories
            </h1>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {categories.length < 15 && (
                <button
                  type="button"
                  disabled={seedingStarter}
                  onClick={() => void handleLoadStarterCategories()}
                  className="hidden sm:inline-flex surface-card min-h-[38px] items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl px-3 text-xs font-semibold whitespace-nowrap text-brand-ink hover:bg-accent/60 disabled:opacity-60 transition"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span className="btn-label-stack">
                    <span data-hidden={seedingStarter ? 'true' : undefined}>Starter Pack</span>
                    <span data-hidden={seedingStarter ? undefined : 'true'}>Loading…</span>
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingGroup(null);
                  setGroupModalOpen(true);
                }}
                className="surface-card inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl sm:rounded-2xl px-2.5 sm:px-3.5 text-xs sm:text-sm font-medium whitespace-nowrap text-[#111820] dark:text-[#F2F2F3] hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E] transition"
              >
                <FolderPlus className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span>Group</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCat(null);
                  setDefaultGroupId(orderedAllGroups[0]?.id);
                  setDefaultCatType('expense');
                  setCatModalOpen(true);
                }}
                className="btn-primary inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl sm:rounded-2xl px-3 sm:px-3.5 text-xs sm:text-sm font-medium whitespace-nowrap transition"
              >
                <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span>Add Category</span>
              </button>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9A9AA3]">
            Drag to put favorites first — reflected in Quick Entry, Budget, and Bills
          </p>
        </div>

        {/* Standardized left-aligned filter tabs + Expand/Collapse all */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="surface-recessed filter-track-compact inline-flex rounded-2xl p-1">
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
                onClick={() => {
                  triggerHaptic('selection');
                  setTypeFilter(tab.id);
                }}
                className={`min-h-[32px] rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                  typeFilter === tab.id
                    ? 'seg-pill-active'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {collapsibleKeys.length > 0 && (
            <button
              type="button"
              onClick={handleToggleExpandAll}
              className="inline-flex min-h-[34px] lg:min-h-[30px] lg:h-[30px] items-center gap-1.5 rounded-xl lg:rounded-full px-3 text-xs font-semibold text-brand-ink hover:bg-accent/60 transition"
            >
              <span>{anyExpanded ? 'Collapse all' : 'Expand all'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible, Draggable Parent Groups */}
      {groupedSections.sections.length === 0 && groupedSections.ungrouped.length === 0 ? (
        <div className="surface-card rounded-[24px] p-10 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-brand-ink">
            <FolderPlus className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            No categories or groups yet
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Create collapsible category groups for Food, Transport, Bills, or Income.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={seedingStarter}
              onClick={() => void handleLoadStarterCategories()}
              className="btn-primary inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium whitespace-nowrap disabled:opacity-60"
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
              className="surface-card inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
            >
              <FolderPlus className="h-4 w-4" />
              Add Group
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {groupedSections.sections.map(({group, items}, idx) => {
            const isExpanded = Boolean(expandedGroups[group.id]);
            const tone = CATEGORY_COLOR_META[group.color] ?? CATEGORY_COLOR_META.sage;
            const totalLimit = items.reduce((s, c) => s + (c.monthlyLimit || 0), 0);
            const isDraggingThis = draggingGroupId === group.id;
            const isDragTarget = dragOverGroupId === group.id && draggingGroupId !== group.id;

            return (
              <section
                key={group.id}
                data-category-group-id={group.id}
                draggable={groupedSections.sections.length > 1}
                onDragStart={(e) => {
                  if (draggingCat) return;
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', `grp:${group.id}`);
                  setDraggingGroupId(group.id);
                }}
                onDragOver={(e) => {
                  if (!draggingGroupId || draggingCat) return;
                  e.preventDefault();
                  if (draggingGroupId !== group.id) setDragOverGroupId(group.id);
                }}
                onDragLeave={() => {
                  if (dragOverGroupId === group.id) setDragOverGroupId(null);
                }}
                onDrop={(e) => {
                  if (!draggingGroupId || draggingCat) return;
                  e.preventDefault();
                  commitGroupMove(draggingGroupId, group.id);
                  setDraggingGroupId(null);
                  setDragOverGroupId(null);
                }}
                onDragEnd={() => {
                  setDraggingGroupId(null);
                  setDragOverGroupId(null);
                }}
                className={`surface-card rounded-2xl overflow-hidden transition ${
                  isDragTarget
                    ? 'ring-2 ring-brand-ink/55 bg-accent/20'
                    : isDraggingThis
                      ? 'opacity-50'
                      : ''
                }`}
              >
                <div
                  className={`group flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 ${
                    isExpanded
                      ? 'bg-[#F8F7FC] dark:bg-[#19152B] border-b border-[#15102A]/[0.06] dark:border-white/[0.06]'
                      : ''
                  }`}
                >
                  <div className="flex flex-1 items-center gap-2 min-w-0">
                    {groupedSections.sections.length > 1 && (
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={`Drag to reorder ${group.name} group`}
                        title="Drag to reorder group"
                        onTouchStart={(e) => {
                          e.stopPropagation();
                          touchDragRef.current = {
                            kind: 'group',
                            id: group.id,
                            startY: e.touches[0]?.clientY ?? 0,
                          };
                          setDraggingGroupId(group.id);
                        }}
                        className="touch-none cursor-grab active:cursor-grabbing flex h-8 w-6 shrink-0 items-center justify-center rounded-lg text-[#9AA8B6] hover:text-brand-ink"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleExpand(group.id)}
                      aria-expanded={isExpanded}
                      data-group-toggle={group.id}
                      className="no-press flex flex-1 items-center gap-2.5 min-w-0 min-h-[38px] text-left"
                    >
                      <span
                        className={`icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tone.bg} ${tone.text}`}
                      >
                        <CategoryIcon icon={group.icon} className="h-4 w-4" />
                      </span>
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          dir="auto"
                          title={group.name}
                          className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {group.name}
                        </span>
                        <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#F1F0F6] dark:bg-[#2A2B2E] px-1.5 text-[11px] font-semibold tabular-nums text-[#4E5D6C] dark:text-[#A99EC9]">
                          {items.length}
                        </span>
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                    {group.groupType === 'expense' && totalLimit > 0 && (
                      <span className="hidden sm:inline min-w-[100px] text-right text-xs tabular-nums text-[#738291] dark:text-[#9A9AA3] mr-1">
                        <MoneyText
                          value={formatCurrency(totalLimit, currency, {
                            compact: totalLimit >= 100_000,
                            masked: privacyMode,
                          })}
                          muteCents={false}
                        />
                        /mo
                      </span>
                    )}

                    {groupedSections.sections.length > 1 && (
                      <div className="hidden sm:flex items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveGroupByOffset(group.id, -1)}
                          aria-label={`Move ${group.name} group up`}
                          className="flex h-7 w-6 items-center justify-center rounded-md text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] hover:text-brand-ink disabled:opacity-25 transition"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === groupedSections.sections.length - 1}
                          onClick={() => moveGroupByOffset(group.id, 1)}
                          aria-label={`Move ${group.name} group down`}
                          className="flex h-7 w-6 items-center justify-center rounded-md text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] hover:text-brand-ink disabled:opacity-25 transition"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                      </div>
                    )}

                    <Tooltip label="Add category to group">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCat(null);
                          setDefaultGroupId(group.id);
                          setDefaultCatType(group.groupType);
                          setCatModalOpen(true);
                        }}
                        aria-label={`Add category to ${group.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </Tooltip>

                    <Tooltip label="Edit group">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingGroup(group);
                          setGroupModalOpen(true);
                        }}
                        aria-label={`Edit ${group.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-xl text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </Tooltip>

                    <button
                      type="button"
                      onClick={() => toggleExpand(group.id)}
                      aria-label={isExpanded ? `Collapse ${group.name}` : `Expand ${group.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-xl text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-150 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.05]">
                    {items.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-[#738291] dark:text-[#6E7E8F]">
                        No subcategories yet. Tap + to add one.
                      </div>
                    ) : (
                      items.map((cat, catIdx) =>
                        renderCategoryRow(cat, items, group.id, catIdx, true)
                      )
                    )}
                  </div>
                )}
              </section>
            );
          })}

          {groupedSections.ungrouped.length > 0 && (
            <section className="surface-card rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => toggleExpand('__ungrouped__')}
                aria-expanded={Boolean(expandedGroups['__ungrouped__'])}
                className="no-press flex w-full items-center justify-between px-4 py-3 text-left hover:bg-[#F8F7FC] dark:hover:bg-[#19152B] transition"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                    Other Categories
                  </span>
                  <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#F1F0F6] dark:bg-[#2A2B2E] px-1.5 text-[11px] font-semibold tabular-nums text-[#4E5D6C] dark:text-[#A99EC9]">
                    {groupedSections.ungrouped.length}
                  </span>
                </div>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-[#738291] transition-transform duration-150 ${
                    expandedGroups['__ungrouped__'] ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {expandedGroups['__ungrouped__'] && (
                <div className="border-t border-[#15102A]/[0.06] dark:border-white/[0.06] divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.05]">
                  {groupedSections.ungrouped.map((cat, idx) =>
                    renderCategoryRow(cat, groupedSections.ungrouped, '__ungrouped__', idx, false)
                  )}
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
