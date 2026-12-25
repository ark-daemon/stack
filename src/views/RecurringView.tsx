import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  GripVertical,
  Layers,
  List,
  PauseCircle,
  Play,
  Plus,
  Repeat,
  RotateCcw,
} from '../components/icons';
import {CategoryIcon} from '../components/CategoryIcon';
import {MoneyText} from '../components/MoneyText';
import {RecurringModal} from '../components/RecurringModal';
import {SlideToPayButton} from '../components/SlideToPayButton';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {useFinance} from '../context/FinanceContext';
import {toast} from 'sonner';
import {computeNextPaydayDate} from '../lib/financeMetrics';
import {getRoutineTotal} from '../lib/routines';
import {
  formatAppDate,
  formatCurrency,
  formatMonthLabel,
  formatRelativeDate,
  formatShortDate,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  getRecurringMonthDays,
  isAutoLogEnabled,
  isRecurringPaidForCycle,
  rewindDateByCadence,
} from '../lib/recurring';
import {
  CATEGORY_COLOR_META,
  RECURRING_CADENCE_META,
  type RecurringItem,
  type ScopeFilter,
  type Transaction,
} from '../types/finance';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

interface RecurringViewProps {
  onOpenManageRoutines?: () => void;
}

export const RecurringView: React.FC<RecurringViewProps> = ({onOpenManageRoutines}) => {
  const {
    profile,
    categories,
    recurringItems,
    paydaySchedule,
    currency,
    privacyMode,
    togetherSpace,
    convertToBase,
    markRecurringPaid,
    revertRecurringPayment,
    logRoutinePreset,
    reorderRoutines,
    deleteTransaction,
  } = useFinance();

  const [sectionTab, setSectionTab] = useState<'bills' | 'routines'>('bills');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [calFlipDir, setCalFlipDir] = useState<'next' | 'prev' | null>(null);
  const calSwipeStartXRef = useRef<number | null>(null);
  const calContainerRef = useRef<HTMLElement | null>(null);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringItem | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [revertingId, setRevertingId] = useState<string | null>(null);
  const [paidSectionOpen, setPaidSectionOpen] = useState(true);
  const payingIdsRef = useRef<Set<string>>(new Set());
  const [paidUndoMap, setPaidUndoMap] = useState<
    Record<
      string,
      {
        prev: {
          nextDueDate: string;
          completedPayments: number;
          completedTotalAmount: number;
          status: 'active' | 'paused';
          lastPaidDate?: string;
        };
        tx: Transaction | null;
      }
    >
  >({});
  const [draggingRoutineId, setDraggingRoutineId] = useState<string | null>(null);
  const [dragOverRoutineId, setDragOverRoutineId] = useState<string | null>(null);
  const routines = profile?.routines ?? [];

  useEffect(() => {
    if (selectedDay === null || viewMode !== 'calendar') return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (calContainerRef.current?.contains(target)) return;
      if (target.closest('[data-cal-upcoming-row]')) return;
      setSelectedDay(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedDay(null);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedDay, viewMode]);

  const stepCalendarMonth = (delta: -1 | 1) => {
    triggerHaptic('selection');
    setCalFlipDir(delta > 0 ? 'next' : 'prev');
    setMonthKey((m) => shiftMonthKey(m, delta));
    setSelectedDay(null);
  };

  const todayISO = getTodayISO();
  const currentMonthShort = useMemo(() => {
    const [y, m] = todayISO.split('-').map(Number);
    return new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-US', {month: 'short'});
  }, [todayISO]);
  const {nextPaydayISO} = useMemo(
    () => computeNextPaydayDate(todayISO, paydaySchedule),
    [todayISO, paydaySchedule]
  );

  const handleMoveRoutine = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= routines.length || fromIdx === toIdx) return;
    triggerHaptic('selection');
    const ids = routines.map((r) => r.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    void reorderRoutines(ids);
  };

  const filtered = useMemo(() => {
    return recurringItems
      .filter((r) => {
        if (scopeFilter === 'mine' && r.scope === 'together') return false;
        if (scopeFilter === 'together' && r.scope !== 'together') return false;
        return true;
      })
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
  }, [recurringItems, scopeFilter]);

  const summary = useMemo(() => {
    let monthlyBills = 0;
    let monthlyIncome = 0;
    let dueThisCutoffCount = 0;
    let dueThisCutoffTotal = 0;

    for (const item of filtered) {
      if (item.status !== 'active') continue;
      const mult = RECURRING_CADENCE_META[item.cadence].monthlyMultiplier;
      const baseAmt = convertToBase(item.amount, item.currency) * mult;
      if (item.type === 'expense') monthlyBills += baseAmt;
      else monthlyIncome += baseAmt;
      if (!isRecurringPaidForCycle(item, todayISO) && item.nextDueDate <= nextPaydayISO) {
        dueThisCutoffCount += 1;
        if (item.type === 'expense') {
          dueThisCutoffTotal += convertToBase(item.amount, item.currency);
        }
      }
    }

    return {
      monthlyBills,
      annualBills: monthlyBills * 12,
      monthlyIncome,
      dueThisCutoffCount,
      dueThisCutoffTotal,
    };
  }, [filtered, convertToBase, nextPaydayISO, todayISO]);

  const sections = useMemo(() => {
    const dueThisCutoff: RecurringItem[] = [];
    const later: RecurringItem[] = [];
    const paidThisMonth: RecurringItem[] = [];
    const paused: RecurringItem[] = [];

    for (const item of filtered) {
      if (item.status === 'paused') {
        paused.push(item);
      } else if (isRecurringPaidForCycle(item, todayISO)) {
        paidThisMonth.push(item);
      } else if (item.nextDueDate <= nextPaydayISO) {
        dueThisCutoff.push(item);
      } else {
        later.push(item);
      }
    }
    return {dueThisCutoff, later, paidThisMonth, paused};
  }, [filtered, nextPaydayISO, todayISO]);

  const calendarCells = useMemo(() => {
    const [yStr, mStr] = monthKey.split('-');
    const year = Number(yStr);
    const monthIdx = Number(mStr) - 1;
    const firstDow = new Date(year, monthIdx, 1).getDay();
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const byDay = new Map<number, RecurringItem[]>();
    for (const item of filtered) {
      const days = getRecurringMonthDays(item, monthKey);
      for (const day of days) {
        const list = byDay.get(day) ?? [];
        list.push(item);
        byDay.set(day, list);
      }
    }

    const cells: (null | {day: number; items: RecurringItem[]})[] = [];
    for (let i = 0; i < firstDow; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({day: d, items: byDay.get(d) ?? []});
    }
    return cells;
  }, [monthKey, filtered]);

  const handleUndoPaid = async (
    item: RecurringItem,
    explicitUndo?: {
      prev: {
        nextDueDate: string;
        completedPayments: number;
        completedTotalAmount: number;
        status: 'active' | 'paused';
        lastPaidDate?: string;
      };
      tx: Transaction | null;
    },
    e?: React.MouseEvent
  ) => {
    e?.stopPropagation();
    if (revertingId === item.id || payingIdsRef.current.has(item.id)) return;
    setRevertingId(item.id);
    payingIdsRef.current.add(item.id);
    try {
      const undoInfo = explicitUndo ?? paidUndoMap[item.id];
      const prevSnapshot = undoInfo?.prev ?? {
        nextDueDate: rewindDateByCadence(item.nextDueDate, item.cadence),
        completedPayments: Math.max(0, (item.completedPayments ?? 1) - 1),
        completedTotalAmount: Math.max(
          0,
          Math.round(((item.completedTotalAmount ?? item.amount) - item.amount) * 100) / 100
        ),
        status: 'active' as const,
        lastPaidDate: '',
      };
      await revertRecurringPayment(item, prevSnapshot, undoInfo?.tx ?? null);
      setPaidUndoMap((prev) => {
        if (!(item.id in prev)) return prev;
        const next = {...prev};
        delete next[item.id];
        return next;
      });
      triggerHaptic('selection');
      toast(`Undid payment for ${item.title}`);
    } finally {
      payingIdsRef.current.delete(item.id);
      setRevertingId(null);
    }
  };

  const handleMarkPaid = async (item: RecurringItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (payingIdsRef.current.has(item.id) || isRecurringPaidForCycle(item, todayISO)) return;
    payingIdsRef.current.add(item.id);
    setPayingId(item.id);
    const prevSnapshot = {
      nextDueDate: item.nextDueDate,
      completedPayments: item.completedPayments ?? 0,
      completedTotalAmount: item.completedTotalAmount ?? 0,
      status: item.status,
      lastPaidDate: item.lastPaidDate ?? '',
    };
    try {
      const loggedTx = await markRecurringPaid(item);
      const undoEntry = {prev: prevSnapshot, tx: loggedTx};
      setPaidUndoMap((prev) => ({...prev, [item.id]: undoEntry}));
      setPaidSectionOpen(true);
      triggerHaptic('impact');
      toast.success(
        `${item.type === 'income' ? 'Received' : `Paid for ${currentMonthShort}`}: ${item.title}`,
        {
          duration: 5000,
          action: {
            label: 'Undo',
            onClick: () => {
              void handleUndoPaid(item, undoEntry);
            },
          },
        }
      );
    } finally {
      payingIdsRef.current.delete(item.id);
      setPayingId(null);
    }
  };

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const renderRow = (item: RecurringItem) => {
    const isPaidCycle = isRecurringPaidForCycle(item, todayISO);
    const overdue = !isPaidCycle && item.status === 'active' && item.nextDueDate < todayISO;
    const isIncome = item.type === 'income';
    const matchedCat = categoryMap.get(item.categoryId);
    const shortDue = formatShortDate(item.nextDueDate);
    const relDue = formatRelativeDate(item.nextDueDate);
    const dueLabel = relDue === shortDue ? `Due ${shortDue}` : `Due ${shortDue} (${relDue})`;
    const rowMeta = [
      RECURRING_CADENCE_META[item.cadence].shortLabel,
      item.paymentHandling === 'auto' ? 'Auto-deduct' : 'Manual',
      isPaidCycle
        ? `Paid ${formatShortDate(item.lastPaidDate || todayISO)} · Next due ${shortDue}`
        : overdue
          ? `Overdue (${shortDue})`
          : dueLabel,
      item.endCondition === 'payments' && item.maxPayments
        ? `${item.completedPayments ?? 0}/${item.maxPayments} paid`
        : item.endCondition === 'until_date' && item.endDate
          ? `Ends ${formatShortDate(item.endDate)}`
          : null,
      item.accountName,
      item.scope === 'together' && togetherSpace ? togetherSpace.name : null,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <div
        key={`${item.scope ?? 'mine'}_${item.id}`}
        data-recurring-row={item.id}
        data-recurring-paid={isPaidCycle ? 'true' : 'false'}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-5 py-3.5 hover:bg-[#F8F7FC] dark:hover:bg-[#1B1B20] transition"
      >
        <button
          type="button"
          onClick={() => {
            setEditing(item);
            setModalOpen(true);
          }}
          className="flex flex-1 items-start gap-3.5 min-w-0 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-ink/40"
        >
          <div
            className={`icon-squircle mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] ${
              item.status === 'paused'
                ? 'bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-[#738291] dark:text-[#6E7E8F]'
                : overdue
                  ? 'bg-[#FDECEF] dark:bg-[#351820] text-[#C84050] dark:text-[#F87D8A]'
                  : isIncome
                    ? 'bg-cf-pos-soft text-cf-pos'
                    : matchedCat
                      ? `${(CATEGORY_COLOR_META[matchedCat.color] ?? CATEGORY_COLOR_META.slate).bg} ${(CATEGORY_COLOR_META[matchedCat.color] ?? CATEGORY_COLOR_META.slate).text}`
                      : 'bg-[#EFEBFD] dark:bg-[var(--surface-elevated)] text-brand-ink'
            }`}
          >
            {item.status === 'paused' ? (
              <PauseCircle className="h-4.5 w-4.5" />
            ) : matchedCat ? (
              <CategoryIcon icon={matchedCat.icon} className="h-4.5 w-4.5" />
            ) : (
              <Repeat className="h-4.5 w-4.5" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <p
                dir="auto"
                title={item.title}
                className="line-clamp-2 break-words text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
              >
                {item.title}
              </p>
              {isAutoLogEnabled(item) && (
                <span
                  data-recurring-auto-badge
                  className="inline-flex shrink-0 items-center rounded-full bg-accent px-1.5 py-px text-[10px] font-semibold text-brand-ink"
                >
                  Auto
                </span>
              )}
            </div>
            <p
              title={rowMeta}
              className="mt-0.5 truncate text-xs text-[#738291] dark:text-[#6E7E8F]"
            >
              {rowMeta}
            </p>
          </div>
        </button>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2.5 sm:gap-3 sm:shrink-0">
          <span
            className={`text-sm font-medium tabular-nums whitespace-nowrap ${
              isIncome
                ? 'text-cf-pos'
                : 'text-[#1E1D26] dark:text-[#F2F1FA]'
            }`}
          >
            <MoneyText
              value={`${isIncome ? '+' : '−'}${formatCurrency(item.amount, item.currency, {
                masked: privacyMode,
              })}`}
            />
          </span>

          {item.status === 'active' &&
            (isPaidCycle ? (
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <span
                  data-paid-badge={item.id}
                  className="inline-flex h-8 min-h-0 items-center gap-1 rounded-lg bg-[#E6F8F0]/90 dark:bg-[#133326]/90 border-2 border-dashed border-[#1F7A5A]/60 dark:border-[#4ADEA8]/60 px-2.5 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#146C4C] dark:text-[#4ADEA8] -rotate-3 shadow-xs whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" weight="fill" />
                  {isIncome ? `RCVD · ${currentMonthShort}` : `PAID · ${currentMonthShort}`}
                </span>
                <button
                  type="button"
                  data-undo-paid-btn={item.id}
                  disabled={revertingId === item.id}
                  onClick={(e) => void handleUndoPaid(item, undefined, e)}
                  className="inline-flex h-9 min-h-0 items-center gap-1 rounded-full border border-[#15102A]/[0.09] dark:border-white/[0.1] bg-white dark:bg-[var(--surface-elevated)] px-3 text-xs font-medium text-[#4C4E63] dark:text-[#D5D5DC] hover:bg-[#F4F3FB] dark:hover:bg-[#2A2B2E] disabled:opacity-50 transition whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3 shrink-0" />
                  <span className="btn-label-stack">
                    <span data-hidden={revertingId === item.id ? 'true' : undefined}>Undo</span>
                    <span data-hidden={revertingId === item.id ? undefined : 'true'}>Undoing…</span>
                  </span>
                </button>
              </div>
            ) : (
              <SlideToPayButton
                dataId={item.id}
                label={isIncome ? 'Slide received' : 'Slide to pay'}
                busyLabel="Logging…"
                busy={payingId === item.id}
                onConfirm={(e) => void handleMarkPaid(item, e as unknown as React.MouseEvent)}
              />
            ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6 pt-1 sm:pt-0 scroll-mt-16">
      {/* Header with standardized left-aligned filter pills */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-[22px] sm:text-3xl font-bold tracking-tight text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
            Bills &amp; Routines
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            {sectionTab === 'routines' && onOpenManageRoutines ? (
              <button
                type="button"
                onClick={onOpenManageRoutines}
                className="btn-primary inline-flex h-11 shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition"
              >
                <Plus className="h-4 w-4 shrink-0" />
                New Routine
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setModalOpen(true);
                }}
                className="btn-primary inline-flex h-11 shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold transition"
              >
                <Plus className="h-4 w-4 shrink-0" />
                Add Bill
              </button>
            )}
          </div>
        </div>

        {/* Full-height rounded-full pill switchers */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Bills and routines view"
            className="inline-flex h-11 items-stretch rounded-full surface-recessed p-1 gap-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sectionTab === 'bills'}
              onClick={() => {
                if (sectionTab !== 'bills') triggerHaptic('selection');
                setSectionTab('bills');
              }}
              className={`no-press inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors ${
                sectionTab === 'bills'
                  ? 'seg-pill-active'
                  : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
              }`}
            >
              <Repeat className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Bills</span>
              <span className="hidden sm:inline">Scheduled Bills</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sectionTab === 'routines'}
              onClick={() => {
                if (sectionTab !== 'routines') triggerHaptic('selection');
                setSectionTab('routines');
              }}
              className={`no-press inline-flex h-full items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors ${
                sectionTab === 'routines'
                  ? 'seg-pill-active'
                  : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
              }`}
            >
              <Layers className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Routines ({routines.length})</span>
              <span className="hidden sm:inline">1-Tap Routines ({routines.length})</span>
            </button>
          </div>

          {sectionTab === 'bills' && (
            <>
              <div className="inline-flex h-11 items-stretch rounded-full surface-recessed p-1 gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode !== 'list') triggerHaptic('selection');
                    setViewMode('list');
                  }}
                  className={`no-press inline-flex h-full items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                    viewMode === 'list'
                      ? 'seg-pill-active'
                      : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                  <span>List</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode !== 'calendar') triggerHaptic('selection');
                    setViewMode('calendar');
                  }}
                  className={`no-press inline-flex h-full items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                    viewMode === 'calendar'
                      ? 'seg-pill-active'
                      : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
                  }`}
                >
                  <CalendarIcon className="h-3.5 w-3.5" />
                  <span>Calendar</span>
                </button>
              </div>

              <SpaceDropdown
                mode="filter"
                value={scopeFilter}
                onChange={setScopeFilter}
                ariaLabel="Filter recurring items by space"
                className="min-h-[42px] rounded-full text-xs"
              />
            </>
          )}
        </div>
      </div>

      {sectionTab === 'routines' ? (
        <div className="space-y-3">
          {routines.length === 0 ? (
            <div className="surface-card rounded-2xl py-8 px-4 text-center space-y-3">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-accent text-brand-ink">
                <Layers className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                  No 1-tap routines yet
                </p>
                <p className="text-xs text-[#4E5D6C] dark:text-[#9AA8B6] max-w-sm mx-auto">
                  Bundle everyday trips like Workday Commute or Morning Coffee so they log in one tap from Home.
                </p>
              </div>
              {onOpenManageRoutines && (
                <button
                  type="button"
                  onClick={onOpenManageRoutines}
                  className="btn-primary inline-flex h-9 min-h-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Routine
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {routines.map((routine, idx) => {
                const total = getRoutineTotal(routine);
                const isDragOver = dragOverRoutineId === routine.id && draggingRoutineId !== routine.id;
                return (
                  <div
                    key={routine.id}
                    draggable={routines.length > 1}
                    onDragStart={() => setDraggingRoutineId(routine.id)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (draggingRoutineId && draggingRoutineId !== routine.id) {
                        setDragOverRoutineId(routine.id);
                      }
                    }}
                    onDragLeave={() => {
                      if (dragOverRoutineId === routine.id) setDragOverRoutineId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (draggingRoutineId && draggingRoutineId !== routine.id) {
                        const fromIdx = routines.findIndex((r) => r.id === draggingRoutineId);
                        if (fromIdx >= 0) handleMoveRoutine(fromIdx, idx);
                      }
                      setDraggingRoutineId(null);
                      setDragOverRoutineId(null);
                    }}
                    onDragEnd={() => {
                      setDraggingRoutineId(null);
                      setDragOverRoutineId(null);
                    }}
                    className={`surface-card min-w-0 rounded-2xl p-3.5 space-y-2.5 transition ${
                      isDragOver ? 'border-brand-ink bg-accent/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {routines.length > 1 && (
                          <span
                            title="Drag to reorder"
                            className="cursor-grab text-[#9AA8B6] hover:text-brand-ink shrink-0"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                        )}
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-brand-ink">
                          <CategoryIcon icon={routine.icon} className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <p
                            dir="auto"
                            title={routine.name}
                            className="text-sm font-semibold truncate text-[#111820] dark:text-[#F1F5F9]"
                          >
                            {routine.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[#738291] dark:text-[#8A99A8] tabular-nums">
                            <span className="whitespace-nowrap">
                              {routine.legs.length} {routine.legs.length === 1 ? 'leg' : 'legs'}
                            </span>
                            <span aria-hidden="true" className="hidden min-[390px]:inline opacity-50">
                              ·
                            </span>
                            <span className="whitespace-nowrap font-medium text-[#4E5D6C] dark:text-[#B3B3B8]">
                              <MoneyText value={formatCurrency(total, currency, {masked: privacyMode})} />
                            </span>
                          </div>
                        </div>
                      </div>

                      {onOpenManageRoutines && (
                        <button
                          type="button"
                          onClick={onOpenManageRoutines}
                          aria-label={`Edit ${routine.name}`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#738291] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] hover:text-brand-ink transition"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#15102A]/[0.05] dark:border-white/[0.06] min-w-0">
                      <p
                        title={routine.legs.map((l) => l.label).join(' + ')}
                        className="truncate text-[11px] text-[#738291] dark:text-[#8A99A8] min-w-0"
                      >
                        {routine.legs.map((l) => l.label).join(' + ')}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('impact');
                          void logRoutinePreset(routine).then(({count, createdTransactions}) => {
                            if (count <= 0) return;
                            triggerHaptic('success');
                            toast.success(
                              `Logged ${routine.name} (${formatCurrency(total, currency, {masked: privacyMode})})`,
                              {
                                duration: 4800,
                                ...(createdTransactions?.length
                                  ? {
                                      action: {
                                        label: 'Undo',
                                        onClick: () => {
                                          void (async () => {
                                            for (const tx of createdTransactions) {
                                              await deleteTransaction(tx);
                                            }
                                            toast(`Removed ${routine.name}`);
                                          })();
                                        },
                                      },
                                    }
                                  : {}),
                              }
                            );
                          });
                        }}
                        className="btn-primary inline-flex h-8 min-h-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium shrink-0"
                      >
                        <Play className="h-3 w-3" weight="fill" />
                        <span>Log now</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <>

      {/* KPI Strip (2 clean cards; cutoff subtotal moved onto section header) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="surface-hero rounded-[24px] p-3.5 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">Monthly Bills</p>
          <p
            title={privacyMode ? undefined : formatCurrency(summary.monthlyBills, currency)}
            className="mt-1 text-[clamp(1rem,4vw,1.25rem)] xl:text-2xl font-semibold tracking-[-0.025em] tabular-nums text-[#1E1D26] dark:text-[#F2F1FA] break-words"
          >
            <span className="xl:hidden">
              <MoneyText
                value={formatCurrency(summary.monthlyBills, currency, {
                  compact: Math.abs(summary.monthlyBills) >= 100_000,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden xl:inline">
              <MoneyText
                value={formatCurrency(summary.monthlyBills, currency, {
                  compact: Math.abs(summary.monthlyBills) >= 100_000_000,
                  masked: privacyMode,
                })}
              />
            </span>
          </p>
        </div>
        <div className="surface-card rounded-[24px] p-3.5 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#6E6C7A] dark:text-[#6E7E8F]">Yearly Total</p>
          <p
            title={privacyMode ? undefined : formatCurrency(summary.annualBills, currency)}
            className="mt-1 text-[clamp(1rem,4vw,1.25rem)] xl:text-2xl font-semibold tracking-[-0.025em] tabular-nums text-[#1E1D26] dark:text-[#F2F1FA] break-words"
          >
            <span className="xl:hidden">
              <MoneyText
                value={formatCurrency(summary.annualBills, currency, {
                  compact: Math.abs(summary.annualBills) >= 100_000,
                  masked: privacyMode,
                })}
              />
            </span>
            <span className="hidden xl:inline">
              <MoneyText
                value={formatCurrency(summary.annualBills, currency, {
                  compact: Math.abs(summary.annualBills) >= 100_000_000,
                  masked: privacyMode,
                })}
              />
            </span>
          </p>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-[28px] p-10 sm:p-12 text-center">
          <div className="icon-squircle mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink">
            <Repeat className="h-6 w-6" />
          </div>
          <p className="mt-4 text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
            No recurring bills or paychecks yet
          </p>
          <p className="mt-1 text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Add rent, utilities, Spotify, or salary schedules, or toggle Recurring inside Quick Entry.
          </p>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="btn-primary mt-5 inline-flex h-10 min-h-0 items-center justify-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-semibold transition"
          >
            <Plus className="h-4 w-4" />
            Add Bill
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <div className="space-y-4">
          {sections.dueThisCutoff.length > 0 ? (
            <section className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#C84050] dark:text-[#F87D8A]">
                  Due This Cutoff ({sections.dueThisCutoff.length})
                </h2>
                <span className="text-[11px] font-medium tabular-nums text-[#738291] dark:text-[#8A99A8]">
                  {summary.dueThisCutoffTotal > 0 ? (
                    <>
                      <MoneyText value={formatCurrency(summary.dueThisCutoffTotal, currency, {masked: privacyMode})} muteCents={false} />
                      {' · '}
                    </>
                  ) : null}
                  Through {formatShortDate(nextPaydayISO)}
                </span>
              </div>
              <div className="surface-card rounded-2xl overflow-hidden list-inset">
                {sections.dueThisCutoff.map(renderRow)}
              </div>
            </section>
          ) : sections.paidThisMonth.length > 0 ? (
            <div
              data-cutoff-cleared-banner
              className="animate-milestone-enter relative overflow-hidden flex items-center justify-between gap-3 rounded-[22px] border border-[#1F7A5A]/22 dark:border-[#4ADEA8]/25 bg-gradient-to-br from-[#EDFBF4] via-[#F7FDF9] to-white dark:from-[#122B22] dark:via-[#152420] dark:to-[#18191D] px-4 py-3.5 shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#1F7A5A] dark:bg-[#4ADEA8] text-white dark:text-[#0C2119] shadow-sm">
                  <CheckCircle2 className="h-5 w-5" weight="fill" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-bold text-[#111820] dark:text-[#F4F4F6]">
                    All bills paid for this cutoff
                  </p>
                  <p className="text-[11px] text-[#3F6B59] dark:text-[#8CCBB2]">
                    You’re clear through {formatShortDate(nextPaydayISO)}
                  </p>
                </div>
              </div>
              <span className="shrink-0 rounded-lg border-2 border-dashed border-[#1F7A5A]/50 dark:border-[#4ADEA8]/50 bg-white/80 dark:bg-black/25 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#146C4C] dark:text-[#4ADEA8] -rotate-3">
                CLEAR
              </span>
            </div>
          ) : null}

          {sections.later.length > 0 && (
            <section className="space-y-2">
              <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9A9AA3]">
                Later ({sections.later.length})
              </h2>
              <div className="surface-card rounded-2xl overflow-hidden list-inset">
                {sections.later.map(renderRow)}
              </div>
            </section>
          )}

          {sections.paidThisMonth.length > 0 && (
            <section data-paid-this-month-section className="space-y-2">
              <button
                type="button"
                onClick={() => setPaidSectionOpen((v) => !v)}
                aria-expanded={paidSectionOpen}
                className="no-press flex w-full items-center justify-between gap-2 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
              >
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#1F7A5A] dark:text-[#4ADEA8]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Paid This Month ({sections.paidThisMonth.length})
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#1F7A5A] dark:text-[#4ADEA8] transition-transform duration-150 ${
                    paidSectionOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <div
                className="stakd-collapse"
                data-open={paidSectionOpen ? 'true' : 'false'}
                aria-hidden={!paidSectionOpen}
              >
                <div className="stakd-collapse-inner">
                  <div className="surface-card rounded-2xl overflow-hidden list-inset">
                    {sections.paidThisMonth.map(renderRow)}
                  </div>
                </div>
              </div>
            </section>
          )}

          {sections.paused.length > 0 && (
            <section className="space-y-2">
              <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                Paused ({sections.paused.length})
              </h2>
              <div className="surface-card rounded-2xl overflow-hidden list-inset">
                {sections.paused.map(renderRow)}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {(() => {
            const monthExpenseItems = calendarCells.flatMap((c) => (c ? c.items : []));
            const seenRemaining = new Set<string>();
            let remainingThisMonth = 0;
            for (const item of monthExpenseItems) {
              if (item.status !== 'active' || item.type !== 'expense') continue;
              const k = `${item.scope ?? 'mine'}_${item.id}`;
              if (seenRemaining.has(k)) continue;
              seenRemaining.add(k);
              if (monthKey === getCurrentMonthKey() && isRecurringPaidForCycle(item, todayISO)) {
                continue;
              }
              remainingThisMonth += convertToBase(item.amount, item.currency);
            }
            const [yPart, mPart] = monthKey.split('-');
            const yearNum = Number(yPart);
            const monthIdx = Number(mPart) - 1;
            const monthNameOnly = new Date(yearNum, monthIdx, 1).toLocaleDateString('en-US', {
              month: 'long',
            });
            const flipClass =
              calFlipDir === 'next'
                ? 'animate-cal-flip-next'
                : calFlipDir === 'prev'
                  ? 'animate-cal-flip-prev'
                  : '';

            // Group flat cells into 7-column week rows so the anchored popover can sit directly above/below the selected row
            const weeks: (null | {day: number; items: RecurringItem[]})[][] = [];
            for (let i = 0; i < calendarCells.length; i += 7) {
              const row = calendarCells.slice(i, i + 7);
              while (row.length < 7) row.push(null);
              weeks.push(row);
            }

            let selectedRowIdx = -1;
            let selectedColIdx = -1;
            let selectedCell: {day: number; items: RecurringItem[]} | null = null;
            if (selectedDay !== null) {
              for (let r = 0; r < weeks.length; r++) {
                for (let c = 0; c < 7; c++) {
                  const cell = weeks[r][c];
                  if (cell && cell.day === selectedDay) {
                    selectedRowIdx = r;
                    selectedColIdx = c;
                    selectedCell = cell;
                    break;
                  }
                }
                if (selectedCell) break;
              }
            }

            const renderMiniBadge = (item: RecurringItem, sizeClass = 'h-9 w-9', iconClass = 'h-4 w-4') => {
              const cat = categoryMap.get(item.categoryId);
              const tone = cat ? CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.slate : null;
              return (
                <span
                  className={`flex ${sizeClass} items-center justify-center rounded-xl shadow-xs ring-[1.5px] ring-white dark:ring-[#18181A] ${
                    item.type === 'income'
                      ? 'bg-[#E2F4EC] text-[#17684B] dark:bg-[#132C23] dark:text-[#4ADEA8]'
                      : tone
                        ? `${tone.bg} ${tone.text}`
                        : 'bg-[#EFEBFD] dark:bg-[#262344] text-brand-ink'
                  }`}
                >
                  {cat ? (
                    <CategoryIcon icon={cat.icon} className={iconClass} />
                  ) : (
                    <Repeat className={iconClass} />
                  )}
                </span>
              );
            };

            const renderDayPopover = (cell: {day: number; items: RecurringItem[]}, colIdx: number, openBelow: boolean) => {
              const dayTotal = cell.items.reduce(
                (sum, it) => sum + convertToBase(it.amount, it.currency),
                0
              );
              const notchPct = Math.min(92, Math.max(8, ((colIdx + 0.5) / 7) * 100));
              const popoverDateLabel = `${monthNameOnly} ${cell.day}`;

              return (
                <div
                  data-cal-day-popover
                  style={{
                    transformOrigin: `${notchPct.toFixed(1)}% ${openBelow ? 'top' : 'bottom'}`,
                  }}
                  className={`animate-cal-popover absolute inset-x-0 z-30 ${
                    openBelow ? 'top-full mt-2.5' : 'bottom-full mb-2.5'
                  }`}
                >
                  <div className="relative rounded-[22px] border border-[#15102A]/[0.09] dark:border-white/[0.11] bg-white dark:bg-[#202024] shadow-[0_18px_42px_-12px_rgba(21,16,42,0.22)] dark:shadow-[0_20px_46px_-12px_rgba(0,0,0,0.72)] overflow-visible">
                    {/* Diamond pointer notch pointing straight at the selected day circle */}
                    <span
                      aria-hidden="true"
                      style={{left: `${notchPct.toFixed(2)}%`}}
                      className={`pointer-events-none absolute -translate-x-1/2 h-3 w-3 rotate-45 bg-white dark:bg-[#202024] border-[#15102A]/[0.09] dark:border-white/[0.11] ${
                        openBelow
                          ? '-top-1.5 border-l border-t'
                          : '-bottom-1.5 border-r border-b'
                      }`}
                    />
                    <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-3 border-b border-[#15102A]/[0.06] dark:border-white/[0.07]">
                      <span className="text-sm font-semibold text-[#111820] dark:text-[#F4F4F6] truncate">
                        {popoverDateLabel}
                      </span>
                      <span className="text-sm font-bold tabular-nums text-[#111820] dark:text-[#F4F4F6] shrink-0">
                        <MoneyText
                          value={formatCurrency(dayTotal, currency, {masked: privacyMode})}
                          muteCents={false}
                        />
                      </span>
                    </div>
                    <div className="relative z-10 max-h-[220px] overflow-y-auto divide-y divide-[#15102A]/[0.05] dark:divide-white/[0.06]">
                      {cell.items.map((item) => {
                        const isPaid = isRecurringPaidForCycle(item, todayISO);
                        return (
                          <button
                            key={`${item.scope ?? 'mine'}_${item.id}`}
                            type="button"
                            onClick={() => {
                              setEditing(item);
                              setModalOpen(true);
                            }}
                            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-[#F8F7FC] dark:hover:bg-white/[0.04] transition-colors duration-150"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="shrink-0">
                                {renderMiniBadge(item, 'h-8 w-8', 'h-4 w-4')}
                              </span>
                              <span className="text-sm font-medium text-[#111820] dark:text-[#F4F4F6] truncate">
                                {item.title}
                              </span>
                              {isPaid && (
                                <Check
                                  className="h-3.5 w-3.5 shrink-0 text-[#1F7A5A] dark:text-[#4ADEA8]"
                                  weight="bold"
                                />
                              )}
                            </div>
                            <span className="text-sm font-semibold tabular-nums text-[#514E66] dark:text-[#B3B3B8] shrink-0">
                              <MoneyText
                                value={formatCurrency(item.amount, item.currency, {masked: privacyMode})}
                                muteCents={false}
                              />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            };

            return (
              <div className="space-y-3">
                {/* Centered hero headline ("Remaining this month") */}
                <div className="text-center pt-1 pb-0.5">
                  <p className="font-display text-[32px] sm:text-4xl font-bold tracking-[-0.03em] tabular-nums text-[#111820] dark:text-[#F4F4F6]">
                    <MoneyText value={formatCurrency(remainingThisMonth, currency, {masked: privacyMode})} />
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#6E6C7A] dark:text-[#9A9AA3]">
                    {monthKey === getCurrentMonthKey()
                      ? 'Remaining this month'
                      : `Scheduled in ${formatMonthLabel(monthKey)}`}
                  </p>
                </div>

                {/* Tactile physical desk-pad calendar with metallic rings & punched holes */}
                <div className="relative pt-3">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute top-0 left-5 right-5 z-10 flex items-center justify-between"
                  >
                    {Array.from({length: 10}).map((_, ringIdx) => (
                      <span
                        key={ringIdx}
                        className="relative flex flex-col items-center"
                      >
                        <span className="h-5 w-2 rounded-full bg-gradient-to-b from-[#EAE8F5] via-[#C9C6DC] to-[#8F8CA6] dark:from-[#6C6E7C] dark:via-[#494B56] dark:to-[#24252B] shadow-[0_2px_4px_rgba(18,14,36,0.28)] ring-1 ring-black/15 dark:ring-white/15" />
                        <span className="-mt-1 h-1.5 w-2.5 rounded-full bg-[#1E1D26]/20 dark:bg-black/60" />
                      </span>
                    ))}
                  </div>

                  <section
                    ref={calContainerRef}
                    key={monthKey}
                    onTouchStart={(e) => {
                      calSwipeStartXRef.current = e.touches[0]?.clientX ?? null;
                    }}
                    onTouchEnd={(e) => {
                      const startX = calSwipeStartXRef.current;
                      calSwipeStartXRef.current = null;
                      if (startX === null) return;
                      const endX = e.changedTouches[0]?.clientX ?? startX;
                      const dx = endX - startX;
                      if (Math.abs(dx) >= 48) {
                        stepCalendarMonth(dx < 0 ? 1 : -1);
                      }
                    }}
                    className={`surface-card rounded-[28px] px-3.5 sm:px-5 pt-6 pb-4 sm:pb-5 ${flipClass}`}
                  >
                    <div className="flex items-center justify-between mb-4 px-0.5">
                      <h2 className="text-base sm:text-lg font-bold tracking-tight text-[#111820] dark:text-[#F4F4F6]">
                        {monthNameOnly}{' '}
                        <span className="font-medium text-[#738291] dark:text-[#8E8F94]">{yPart}</span>
                      </h2>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => stepCalendarMonth(-1)}
                          aria-label="Previous month"
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E0EC] dark:border-white/[0.08] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => stepCalendarMonth(1)}
                          aria-label="Next month"
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E0EC] dark:border-white/[0.08] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center mb-2">
                      {WEEKDAYS.map((d) => (
                        <span key={d} className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F] py-1">
                          {d}
                        </span>
                      ))}
                    </div>

                    <div className="space-y-1 sm:space-y-1.5">
                      {weeks.map((week, rowIdx) => {
                        const showPopoverHere =
                          selectedCell !== null &&
                          selectedCell.items.length > 0 &&
                          rowIdx === selectedRowIdx;
                        const openBelow = rowIdx <= 1;

                        return (
                          <div key={`w_${rowIdx}`} className="relative">
                            {showPopoverHere &&
                              selectedCell &&
                              renderDayPopover(selectedCell, selectedColIdx, openBelow)}

                            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                              {week.map((cell, colIdx) => {
                                if (!cell) {
                                  return <div key={`e_${rowIdx}_${colIdx}`} className="min-h-[52px] sm:min-h-[82px]" />;
                                }
                                const cellISO = `${monthKey}-${String(cell.day).padStart(2, '0')}`;
                                const isToday = cellISO === todayISO;
                                const isSelected = selectedDay === cell.day;
                                const primaryItem = cell.items[0] ?? null;
                                const deckItems = cell.items.slice(0, 3);
                                const hasOverdue = cell.items.some(
                                  (it) =>
                                    !isRecurringPaidForCycle(it, todayISO) &&
                                    it.status === 'active' &&
                                    it.nextDueDate < todayISO
                                );
                                const allPaid =
                                  cell.items.length > 0 &&
                                  cell.items.every((it) => isRecurringPaidForCycle(it, todayISO));

                                return (
                                  <div
                                    key={cell.day}
                                    className={`min-w-0 min-h-[52px] sm:min-h-[82px] rounded-2xl p-1 sm:p-1.5 flex flex-col items-center justify-center sm:items-stretch sm:justify-start gap-1 transition-colors duration-150 ${
                                      isSelected
                                        ? 'sm:bg-[#F3F1FC] sm:dark:bg-[#232038] sm:ring-1.5 sm:ring-brand-ink/40'
                                        : 'sm:border sm:border-[#111820]/[0.05] sm:dark:border-white/[0.06] sm:bg-[#F8F7FC]/75 sm:dark:bg-[var(--surface-input)]/70'
                                    }`}
                                  >
                                    {/* Mobile: peeking stacked icon deck (IMG_6621) or solid dark circle when selected (IMG_6620) */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        triggerHaptic('selection');
                                        setSelectedDay((prev) => (prev === cell.day ? null : cell.day));
                                      }}
                                      aria-pressed={isSelected}
                                      aria-label={`${formatMonthLabel(monthKey, true)} ${cell.day}${
                                        cell.items.length > 0 ? `, ${cell.items.length} scheduled` : ''
                                      }`}
                                      className="sm:hidden flex flex-1 flex-col items-center justify-center w-full"
                                    >
                                      {isSelected ? (
                                        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#1E1D26] text-white dark:bg-[#F2F1FA] dark:text-[#141417] font-bold tabular-nums text-xs shadow-sm">
                                          {cell.day}
                                        </span>
                                      ) : primaryItem ? (
                                        <div
                                          className={`relative flex h-9 items-center justify-center ${
                                            deckItems.length > 2
                                              ? 'w-[48px]'
                                              : deckItems.length > 1
                                                ? 'w-[43px]'
                                                : 'w-9'
                                          }`}
                                        >
                                          {deckItems.map((it, dIdx) => {
                                            const stackCls =
                                              dIdx === 0
                                                ? 'z-30 translate-x-0 scale-100'
                                                : dIdx === 1
                                                  ? 'z-20 translate-x-[6px] scale-[0.91]'
                                                  : 'z-10 translate-x-[12px] scale-[0.82] opacity-95';
                                            return (
                                              <span
                                                key={`${it.scope ?? 'mine'}_${it.id}`}
                                                className={`absolute left-0 top-0 ${stackCls}`}
                                              >
                                                {renderMiniBadge(it, 'h-9 w-9', 'h-4 w-4')}
                                              </span>
                                            );
                                          })}
                                          {/* Tiny corner day/status badge */}
                                          <span
                                            className={`absolute -bottom-1 -right-0.5 z-40 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold tabular-nums leading-none shadow-xs ring-1 ring-white dark:ring-[#18191D] ${
                                              hasOverdue
                                                ? 'bg-[#DC3E4E] text-white'
                                                : allPaid
                                                  ? 'bg-[#1F7A5A] text-white'
                                                  : 'bg-white dark:bg-[#27282D] text-[#1E1D26] dark:text-[#F2F1FA]'
                                            }`}
                                          >
                                            {hasOverdue ? `!${cell.day}` : allPaid ? `✓${cell.day}` : cell.day}
                                          </span>
                                        </div>
                                      ) : (
                                        <span
                                          className={`inline-flex h-7 w-7 items-center justify-center rounded-full tabular-nums text-xs font-medium ${
                                            isToday
                                              ? 'bg-[#1E1D26] text-white dark:bg-[#F2F1FA] dark:text-[#141417] font-semibold'
                                              : 'text-[#4E5D6C] dark:text-[#9A9AA3]'
                                          }`}
                                        >
                                          {cell.day}
                                        </span>
                                      )}
                                    </button>

                                    {/* Desktop day number + inline bill buttons */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        triggerHaptic('selection');
                                        setSelectedDay((prev) => (prev === cell.day ? null : cell.day));
                                      }}
                                      aria-label={`View items for ${formatMonthLabel(monthKey, true)} ${cell.day}`}
                                      className={`hidden sm:inline-flex self-start items-center justify-center tabular-nums text-[11px] font-medium ${
                                        isSelected || isToday
                                          ? 'h-5 w-5 rounded-full bg-[#1E1D26] text-white dark:bg-[#F2F1FA] dark:text-[#141417] font-semibold'
                                          : 'px-0.5 text-[#5A586E] dark:text-[#B4B4BE] hover:underline'
                                      }`}
                                    >
                                      {cell.day}
                                    </button>

                                    <div className="hidden sm:flex flex-col gap-1">
                                      {cell.items.slice(0, 2).map((item) => (
                                        <button
                                          key={`${item.scope ?? 'mine'}_${item.id}`}
                                          type="button"
                                          title={`${item.title} · ${formatCurrency(item.amount, item.currency, {masked: privacyMode})}`}
                                          onClick={() => {
                                            setEditing(item);
                                            setModalOpen(true);
                                          }}
                                          className={`flex items-center justify-between gap-1 rounded-lg px-1.5 py-0.5 text-left text-[10px] font-medium ${
                                            item.type === 'income'
                                              ? 'bg-[#E2F4EC] dark:bg-[#132C23] text-[#17684B] dark:text-[#4ADEA8]'
                                              : 'bg-[#E7E2FF] dark:bg-[#D5CFFF]/[0.14] text-[#2B2166] dark:text-[#E2DCFF] border border-[#D4CBFF]/70 dark:border-[#D5CFFF]/20'
                                          }`}
                                        >
                                          <span className="truncate">{item.title}</span>
                                          <span className="shrink-0 tabular-nums opacity-85">
                                            <MoneyText
                                              value={formatCurrency(item.amount, item.currency, {
                                                compact: item.amount >= 1000,
                                                whole: item.amount < 1000,
                                                masked: privacyMode,
                                              })}
                                              muteCents={false}
                                            />
                                          </span>
                                        </button>
                                      ))}
                                      {cell.items.length > 2 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            triggerHaptic('selection');
                                            setSelectedDay((prev) => (prev === cell.day ? null : cell.day));
                                          }}
                                          className="text-left text-[10px] font-semibold tabular-nums text-brand-ink hover:underline pl-1"
                                        >
                                          +{cell.items.length - 2} more
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>
              </div>
            );
          })()}

          {/* Grouped Upcoming List Below Calendar (IMG_6621 style) */}
          <section data-cal-upcoming-list className="space-y-2.5">
            {(() => {
              const [yStr, mStr] = monthKey.split('-');
              const yearNum = Number(yStr);
              const monthIdx = Number(mStr) - 1;
              const dateGroups: Array<{day: number; iso: string; items: RecurringItem[]}> = [];

              for (const cell of calendarCells) {
                if (!cell || cell.items.length === 0) continue;
                const iso = `${monthKey}-${String(cell.day).padStart(2, '0')}`;
                dateGroups.push({day: cell.day, iso, items: cell.items});
              }

              // On the current month, prioritize today & upcoming dates first, then past dates
              if (monthKey === getCurrentMonthKey()) {
                const upcoming = dateGroups.filter((g) => g.iso >= todayISO);
                const past = dateGroups.filter((g) => g.iso < todayISO);
                dateGroups.length = 0;
                dateGroups.push(...upcoming, ...past);
              }

              const formatGroupDateSub = (iso: string, day: number): string => {
                const targetMs = new Date(yearNum, monthIdx, day).getTime();
                const [ty, tm, td] = todayISO.split('-').map(Number);
                const todayMs = new Date(ty, tm - 1, td).getTime();
                const diffDays = Math.round((targetMs - todayMs) / 86_400_000);
                const shortMonDay = new Date(yearNum, monthIdx, day).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                });
                if (diffDays === 0) return `Today, ${shortMonDay}`;
                if (diffDays === 1) return `Tomorrow, ${shortMonDay}`;
                const weekday = new Date(yearNum, monthIdx, day).toLocaleDateString('en-US', {
                  weekday: 'long',
                });
                return `${weekday}, ${shortMonDay}`;
              };

              const renderUpcomingMini = (item: RecurringItem, sizeClass = 'h-10 w-10') => {
                const cat = categoryMap.get(item.categoryId);
                const tone = cat ? CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.slate : null;
                return (
                  <span
                    className={`flex ${sizeClass} items-center justify-center rounded-xl shadow-xs ring-[1.5px] ring-white dark:ring-[#18181A] ${
                      item.type === 'income'
                        ? 'bg-[#E2F4EC] text-[#17684B] dark:bg-[#132C23] dark:text-[#4ADEA8]'
                        : tone
                          ? `${tone.bg} ${tone.text}`
                          : 'bg-[#EFEBFD] dark:bg-[#262344] text-brand-ink'
                    }`}
                  >
                    {cat ? (
                      <CategoryIcon icon={cat.icon} className="h-4.5 w-4.5" />
                    ) : (
                      <Repeat className="h-4.5 w-4.5" />
                    )}
                  </span>
                );
              };

              return (
                <>
                  <div className="flex items-center justify-between gap-2 px-1">
                    <h3 className="text-sm font-semibold text-[#111820] dark:text-[#F4F4F6]">
                      {monthKey === getCurrentMonthKey() ? 'Upcoming' : `Scheduled in ${formatMonthLabel(monthKey, true)}`}
                    </h3>
                    <span className="inline-flex items-center rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[#514E66] dark:text-[#B3B3B8]">
                      By date
                    </span>
                  </div>

                  <div className="surface-card rounded-2xl overflow-hidden">
                    {dateGroups.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
                        No active recurring items scheduled this month.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#15102A]/[0.06] dark:divide-white/[0.06]">
                        {dateGroups.map((group) => {
                          const isMulti = group.items.length > 1;
                          const groupTotal = group.items.reduce(
                            (sum, it) => sum + convertToBase(it.amount, it.currency),
                            0
                          );
                          const allBills = group.items.every((it) => it.type === 'expense');
                          const allIncome = group.items.every((it) => it.type === 'income');
                          const groupTitle = isMulti
                            ? `${group.items.length} ${allBills ? 'bills' : allIncome ? 'deposits' : 'items'}`
                            : group.items[0].title;
                          const subLabel = formatGroupDateSub(group.iso, group.day);
                          const groupPaid = group.items.every((it) =>
                            isRecurringPaidForCycle(it, todayISO)
                          );

                          return (
                            <button
                              key={group.iso}
                              data-cal-upcoming-row={group.day}
                              type="button"
                              onClick={() => {
                                triggerHaptic('selection');
                                if (isMulti) {
                                  setSelectedDay((prev) => (prev === group.day ? null : group.day));
                                  calContainerRef.current?.scrollIntoView({
                                    behavior: 'smooth',
                                    block: 'nearest',
                                  });
                                } else {
                                  setEditing(group.items[0]);
                                  setModalOpen(true);
                                }
                              }}
                              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#F8F7FC] dark:hover:bg-white/[0.03] transition-colors duration-150"
                            >
                              <div className="flex items-center gap-3.5 min-w-0">
                                {isMulti ? (
                                  <div className="relative h-10 w-10 shrink-0 mt-1">
                                    {group.items
                                      .slice(0, 3)
                                      .reverse()
                                      .map((it, revIdx, arr) => {
                                        const depth = arr.length - 1 - revIdx;
                                        const layerCls =
                                          depth === 0
                                            ? 'z-30 translate-y-0 scale-100'
                                            : depth === 1
                                              ? 'z-20 -translate-y-1.5 scale-[0.9] opacity-95'
                                              : 'z-10 -translate-y-3 scale-[0.8] opacity-85';
                                        return (
                                          <span
                                            key={`${it.scope ?? 'mine'}_${it.id}`}
                                            className={`absolute inset-0 ${layerCls}`}
                                          >
                                            {renderUpcomingMini(it, 'h-10 w-10')}
                                          </span>
                                        );
                                      })}
                                  </div>
                                ) : (
                                  <span className="shrink-0">{renderUpcomingMini(group.items[0])}</span>
                                )}
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <p className="text-sm font-semibold text-[#111820] dark:text-[#F4F4F6] truncate">
                                      {groupTitle}
                                    </p>
                                    {groupPaid && (
                                      <Check
                                        className="h-3.5 w-3.5 shrink-0 text-[#1F7A5A] dark:text-[#4ADEA8]"
                                        weight="bold"
                                      />
                                    )}
                                  </div>
                                  <p className="text-xs text-[#6E6C7A] dark:text-[#9A9AA3] truncate">
                                    {subLabel}
                                  </p>
                                </div>
                              </div>
                              <span className="text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F4F4F6] shrink-0">
                                <MoneyText
                                  value={formatCurrency(
                                    isMulti ? groupTotal : group.items[0].amount,
                                    isMulti ? currency : group.items[0].currency,
                                    {masked: privacyMode}
                                  )}
                                  muteCents={false}
                                />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </section>
        </div>
      )}
        </>
      )}

      <RecurringModal
        open={modalOpen}
        editing={editing}
        defaultScope={scopeFilter === 'together' ? 'together' : 'mine'}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
      />
    </div>
  );
};
