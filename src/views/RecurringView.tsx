import React, {useMemo, useRef, useState} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Calendar as CalendarIcon,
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
import {MerchantLogo, hasMerchantLogo} from '../components/MerchantLogo';
import {MoneyText} from '../components/MoneyText';
import {RecurringModal} from '../components/RecurringModal';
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

    for (const item of filtered) {
      if (item.status !== 'active') continue;
      const mult = RECURRING_CADENCE_META[item.cadence].monthlyMultiplier;
      const baseAmt = convertToBase(item.amount, item.currency) * mult;
      if (item.type === 'expense') monthlyBills += baseAmt;
      else monthlyIncome += baseAmt;
      if (!isRecurringPaidForCycle(item, todayISO) && item.nextDueDate <= nextPaydayISO) {
        dueThisCutoffCount += 1;
      }
    }

    return {
      monthlyBills,
      annualBills: monthlyBills * 12,
      monthlyIncome,
      dueThisCutoffCount,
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
          {item.status !== 'paused' && hasMerchantLogo(item.title) ? (
            <MerchantLogo
              name={item.title}
              color="indigo"
              size="md"
              className="mt-0.5"
              fallbackNode={
                <div
                  className={`icon-squircle mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                    overdue
                      ? 'bg-[#FDECEF] dark:bg-[#351820] text-[#C84050] dark:text-[#F87D8A]'
                      : isIncome
                        ? 'bg-cf-pos-soft text-cf-pos'
                        : 'bg-[#EBF3FB] dark:bg-[#16293B] text-[#2563A8] dark:text-[#75B4F8]'
                  }`}
                >
                  <Repeat className="h-4.5 w-4.5" />
                </div>
              }
            />
          ) : (
            <div
              className={`icon-squircle mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                item.status === 'paused'
                  ? 'bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] text-[#738291] dark:text-[#6E7E8F]'
                  : overdue
                    ? 'bg-[#FDECEF] dark:bg-[#351820] text-[#C84050] dark:text-[#F87D8A]'
                    : isIncome
                      ? 'bg-cf-pos-soft text-cf-pos'
                      : 'bg-[#EBF3FB] dark:bg-[#16293B] text-[#2563A8] dark:text-[#75B4F8]'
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
          )}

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
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-cf-pos-soft border border-[var(--cf-pos)]/20 px-3 text-xs font-semibold text-cf-pos whitespace-nowrap"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  {isIncome ? `Received · ${currentMonthShort}` : `Paid for ${currentMonthShort}`}
                </span>
                <button
                  type="button"
                  data-undo-paid-btn={item.id}
                  disabled={revertingId === item.id}
                  onClick={(e) => void handleUndoPaid(item, undefined, e)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#15102A]/[0.09] dark:border-white/[0.1] bg-white dark:bg-[var(--surface-elevated)] px-2.5 text-xs font-medium text-[#4C4E63] dark:text-[#D5D5DC] hover:bg-[#F4F3FB] dark:hover:bg-[#2A2B2E] disabled:opacity-50 transition whitespace-nowrap"
                >
                  <RotateCcw className="h-3 w-3 shrink-0" />
                  <span className="btn-label-stack">
                    <span data-hidden={revertingId === item.id ? 'true' : undefined}>Undo</span>
                    <span data-hidden={revertingId === item.id ? undefined : 'true'}>Undoing…</span>
                  </span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-mark-paid-btn={item.id}
                disabled={payingId === item.id}
                onClick={(e) => void handleMarkPaid(item, e)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#15102A]/[0.08] dark:border-white/[0.08] bg-[#F4F3FA] dark:bg-[var(--surface-elevated)] px-3.5 text-xs font-medium text-[#2B2840] dark:text-[#E5E5EC] hover:bg-primary hover:text-primary-foreground hover:border-transparent dark:hover:bg-[#25252C] disabled:opacity-50 transition whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="btn-label-stack">
                  <span data-hidden={payingId === item.id ? 'true' : undefined}>
                    {isIncome ? 'Log Received' : 'Mark Paid'}
                  </span>
                  <span data-hidden={payingId === item.id ? undefined : 'true'}>Logging…</span>
                </span>
              </button>
            ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header with standardized left-aligned filter pills directly under title & subtitle */}
      <div className="space-y-2.5 sm:space-y-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F2F2F3] min-w-0 truncate">
              Bills &amp; Routines
            </h1>

            <div className="flex items-center gap-2 shrink-0">
              {sectionTab === 'routines' && onOpenManageRoutines ? (
                <button
                  type="button"
                  onClick={onOpenManageRoutines}
                  className="btn-primary inline-flex min-h-[38px] sm:min-h-[40px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl px-3 sm:px-4 text-xs sm:text-sm font-medium transition"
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
                  className="btn-primary inline-flex min-h-[38px] sm:min-h-[40px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-xl sm:rounded-2xl px-3 sm:px-4 text-xs sm:text-sm font-medium transition"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  Add Bill
                </button>
              )}
            </div>
          </div>
          <p className="text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9A9AA3]">
            Scheduled bills, subscriptions, and 1-tap daily routines
          </p>
        </div>

        {/* Compact left-aligned filter pills directly below title & subtitle */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Bills and routines view"
            className="inline-flex rounded-2xl surface-recessed filter-track-compact p-1 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sectionTab === 'bills'}
              onClick={() => {
                if (sectionTab !== 'bills') triggerHaptic('selection');
                setSectionTab('bills');
              }}
              className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 sm:px-3 text-xs font-semibold transition-colors ${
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
              className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 sm:px-3 text-xs font-semibold transition-colors ${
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
              <div className="inline-flex rounded-2xl surface-recessed filter-track-compact p-1 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (viewMode !== 'list') triggerHaptic('selection');
                    setViewMode('list');
                  }}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors ${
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
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors ${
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
                className="min-h-[38px] rounded-2xl text-xs"
              />
            </>
          )}
        </div>
      </div>

      {sectionTab === 'routines' ? (
        <section className="surface-card rounded-[28px] p-5 sm:p-6 space-y-4">
          {routines.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-brand-ink">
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
                  className="btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl px-4 text-xs font-semibold"
                >
                  <Plus className="h-4 w-4" />
                  Create Routine
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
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
                    className={`min-w-0 rounded-2xl border p-4 space-y-3 transition ${
                      isDragOver
                        ? 'border-brand-ink bg-accent/40'
                        : 'border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {routines.length > 1 && (
                          <span
                            title="Drag to reorder"
                            className="cursor-grab text-[#9AA8B6] hover:text-brand-ink shrink-0"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                        )}
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent text-brand-ink">
                          <CategoryIcon icon={routine.icon} className="h-4.5 w-4.5" />
                        </span>
                        <div className="min-w-0">
                          <p
                            dir="auto"
                            title={routine.name}
                            className="text-sm font-semibold truncate text-[#111820] dark:text-[#F1F5F9]"
                          >
                            {routine.name}
                          </p>
                          <p className="text-xs text-[#738291] dark:text-[#8A99A8] tabular-nums">
                            {routine.legs.length} {routine.legs.length === 1 ? 'leg' : 'legs'} ·{' '}
                            <MoneyText value={formatCurrency(total, currency, {masked: privacyMode})} />
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {routines.length > 1 && (
                          <>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveRoutine(idx, idx - 1)}
                              aria-label={`Move ${routine.name} up`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#738291] hover:bg-white dark:hover:bg-[#2A2B2E] disabled:opacity-30 transition"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === routines.length - 1}
                              onClick={() => handleMoveRoutine(idx, idx + 1)}
                              aria-label={`Move ${routine.name} down`}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#738291] hover:bg-white dark:hover:bg-[#2A2B2E] disabled:opacity-30 transition"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {onOpenManageRoutines && (
                          <button
                            type="button"
                            onClick={onOpenManageRoutines}
                            aria-label={`Edit ${routine.name}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#738291] hover:bg-white dark:hover:bg-[#2A2B2E] hover:text-brand-ink transition"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#15102A]/[0.05] dark:border-white/[0.06] min-w-0">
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
                        className="btn-primary inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold shrink-0"
                      >
                        <Play className="h-3 w-3" weight="fill" />
                        <span>Run now</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="surface-hero rounded-[28px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#544A86] dark:text-[#A8A4BA]">Monthly Bills Run Rate</p>
          <p
            title={privacyMode ? undefined : formatCurrency(summary.monthlyBills, currency)}
            className="mt-1.5 text-[clamp(1rem,4vw,1.25rem)] xl:text-2xl font-semibold tracking-[-0.025em] tabular-nums text-[#1E1D26] dark:text-[#F2F1FA] break-words"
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
        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#6E6C7A] dark:text-[#6E7E8F]">12-Month Commitment</p>
          <p
            title={privacyMode ? undefined : formatCurrency(summary.annualBills, currency)}
            className="mt-1.5 text-[clamp(1rem,4vw,1.25rem)] xl:text-2xl font-semibold tracking-[-0.025em] tabular-nums text-[#1E1D26] dark:text-[#F2F1FA] break-words"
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
        <div className="col-span-2 sm:col-span-1 surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">
            Due This Cutoff · {formatShortDate(nextPaydayISO)}
          </p>
          <p className="mt-1.5 text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-brand-ink">
            {summary.dueThisCutoffCount}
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
            className="btn-primary mt-5 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-medium transition"
          >
            <Plus className="h-4 w-4" />
            Add Recurring
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <div className="space-y-4">
          {sections.dueThisCutoff.length > 0 && (
            <section className="surface-card rounded-[24px] overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[var(--surface-input)]">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#C84050] dark:text-[#F87D8A]">
                  Due This Cutoff ({sections.dueThisCutoff.length})
                </h2>
                <span className="text-[11px] font-medium text-[#738291] dark:text-[#8A99A8]">
                  Through {formatShortDate(nextPaydayISO)}
                </span>
              </div>
              <div className="list-inset">
                {sections.dueThisCutoff.map(renderRow)}
              </div>
            </section>
          )}

          {sections.later.length > 0 && (
            <section className="surface-card rounded-[24px] overflow-hidden">
              <div className="px-4 sm:px-5 py-2.5 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[var(--surface-input)]">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9A9AA3]">
                  Later ({sections.later.length})
                </h2>
              </div>
              <div className="list-inset">
                {sections.later.map(renderRow)}
              </div>
            </section>
          )}

          {sections.paidThisMonth.length > 0 && (
            <section
              data-paid-this-month-section
              className="surface-card rounded-[24px] overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setPaidSectionOpen((v) => !v)}
                aria-expanded={paidSectionOpen}
                className="no-press flex w-full items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F3FAF6] dark:bg-[#121D18] text-left transition-colors hover:bg-[#EAF5F0] dark:hover:bg-[#15241D]"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#1F7A5A] dark:text-[#4ADEA8]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Paid This Month ({sections.paidThisMonth.length})
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-[#1F7A5A] dark:text-[#4ADEA8] transition-transform duration-150 ${
                    paidSectionOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {paidSectionOpen && (
                <div className="list-inset">
                  {sections.paidThisMonth.map(renderRow)}
                </div>
              )}
            </section>
          )}

          {sections.paused.length > 0 && (
            <section className="surface-card rounded-[24px] overflow-hidden">
              <div className="px-4 sm:px-5 py-2.5 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[var(--surface-input)]">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                  Paused ({sections.paused.length})
                </h2>
              </div>
              <div className="list-inset">
                {sections.paused.map(renderRow)}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <section className="surface-card rounded-[28px] p-4 sm:p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#111820] dark:text-[#F1F5F9]">
                {formatMonthLabel(monthKey)}
              </h2>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMonthKey((m) => shiftMonthKey(m, -1));
                    setSelectedDay(null);
                  }}
                  aria-label="Previous month"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMonthKey((m) => shiftMonthKey(m, 1));
                    setSelectedDay(null);
                  }}
                  aria-label="Next month"
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-white/[0.08] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#2A2B2E] transition"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center mb-2">
              {WEEKDAYS.map((d) => (
                <span key={d} className="text-[11px] font-medium text-[#738291] dark:text-[#6E7E8F] py-1">
                  <span className="sm:hidden">{d.slice(0, 1)}</span>
                  <span className="hidden sm:inline">{d}</span>
                </span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`e_${idx}`} className="min-h-[50px] sm:min-h-[82px]" />;
                }
                const cellISO = `${monthKey}-${String(cell.day).padStart(2, '0')}`;
                const isToday = cellISO === todayISO;
                const isSelected = selectedDay === cell.day;

                return (
                  <div
                    key={cell.day}
                    className={`min-w-0 min-h-[50px] sm:min-h-[82px] rounded-xl sm:rounded-2xl border p-1 sm:p-1.5 flex flex-col justify-between sm:justify-start gap-1 transition ${
                      isSelected
                        ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B] sm:border-[#111820]/[0.06] sm:dark:border-white/[0.06] sm:bg-[#F8F7FC] sm:dark:bg-[var(--surface-input)]'
                        : isToday
                          ? 'border-brand-ink/55 bg-[#F8F6FF] dark:bg-[#1B1533]'
                          : 'border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[var(--surface-input)]'
                    }`}
                  >
                    {/* Mobile full-cell accessible button */}
                    <button
                      type="button"
                      onClick={() => setSelectedDay((prev) => (prev === cell.day ? null : cell.day))}
                      aria-pressed={isSelected}
                      aria-label={`${formatMonthLabel(monthKey, true)} ${cell.day}${cell.items.length > 0 ? `, ${cell.items.length} scheduled` : ''}`}
                      className="sm:hidden flex flex-1 flex-col items-center justify-between w-full py-0.5"
                    >
                      <span
                        className={`tabular-nums text-[11px] font-medium ${
                          isSelected || isToday
                            ? 'text-brand-ink font-semibold'
                            : 'text-[#738291] dark:text-[#6E7E8F]'
                        }`}
                      >
                        {cell.day}
                      </span>

                      {cell.items.length > 0 && (
                        <div className="flex items-center justify-center gap-0.5 flex-wrap pb-0.5">
                          {cell.items.slice(0, 3).map((item) => (
                            <span
                              key={`${item.scope ?? 'mine'}_${item.id}`}
                              className={`h-1.5 w-1.5 rounded-full ${
                                item.type === 'income' ? 'bg-[#1F7A5A] dark:bg-[#4ADEA8]' : 'bg-[#C84050] dark:bg-[#F87D8A]'
                              }`}
                            />
                          ))}
                          {cell.items.length > 3 && (
                            <span className="text-[8px] tabular-nums text-[#738291] dark:text-[#6E7E8F] leading-none">
                              +{cell.items.length - 3}
                            </span>
                          )}
                        </div>
                      )}
                    </button>

                    {/* Desktop day number + inline bill buttons */}
                    <button
                      type="button"
                      onClick={() => setSelectedDay((prev) => (prev === cell.day ? null : cell.day))}
                      aria-label={`View items for ${formatMonthLabel(monthKey, true)} ${cell.day}`}
                      className={`hidden sm:inline-block tabular-nums text-[11px] font-medium text-left hover:underline ${
                        isSelected || isToday ? 'text-brand-ink font-semibold' : 'text-[#5A586E] dark:text-[#B4B4BE]'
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
                          onClick={() => setSelectedDay((prev) => (prev === cell.day ? null : cell.day))}
                          className="text-left text-[10px] font-medium tabular-nums text-brand-ink hover:underline pl-1"
                        >
                          +{cell.items.length - 2} more
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Selected Day (mobile + desktop) / All Month Scheduled List (mobile) */}
          <section
            className={`${selectedDay !== null ? 'block' : 'sm:hidden'} surface-card rounded-[28px] overflow-hidden`}
          >
            {(() => {
              const selectedCell =
                selectedDay !== null
                  ? calendarCells.find((c) => c && c.day === selectedDay)
                  : null;
              const dedupedMonthMap = new Map<string, RecurringItem>();
              for (const cell of calendarCells) {
                if (!cell) continue;
                for (const item of cell.items) {
                  const key = `${item.scope ?? 'mine'}_${item.id}`;
                  if (!dedupedMonthMap.has(key)) dedupedMonthMap.set(key, item);
                }
              }
              const itemsToShow = selectedCell
                ? selectedCell.items
                : Array.from(dedupedMonthMap.values());
              return (
                <>
                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[var(--surface-input)]">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9AA8B6]">
                      {selectedDay !== null
                        ? `${formatAppDate(`${monthKey}-${String(selectedDay).padStart(2, '0')}`, {style: 'full'})} (${itemsToShow.length})`
                        : `All Scheduled in ${formatMonthLabel(monthKey, true)} (${itemsToShow.length})`}
                    </h3>
                    {selectedDay !== null && (
                      <button
                        type="button"
                        onClick={() => setSelectedDay(null)}
                        className="text-xs font-medium text-brand-ink"
                      >
                        Close
                      </button>
                    )}
                  </div>
                  {itemsToShow.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-[#738291] dark:text-[#6E7E8F]">
                      {selectedDay !== null
                        ? 'No recurring bills or paychecks scheduled on this date.'
                        : 'No active recurring items scheduled this month.'}
                    </div>
                  ) : (
                    <div className="list-inset">
                      {itemsToShow.map(renderRow)}
                    </div>
                  )}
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
