import React, {useMemo, useState} from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  List,
  PauseCircle,
  Plus,
  Repeat,
} from '../components/icons';
import {RecurringModal} from '../components/RecurringModal';
import {SelectDropdown} from '../components/SelectDropdown';
import {useFinance} from '../context/FinanceContext';
import {useToast} from '../context/ToastContext';
import {
  formatCurrency,
  formatMonthLabel,
  formatRelativeDate,
  formatShortDate,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {getRecurringMonthDays} from '../lib/recurring';
import {
  RECURRING_CADENCE_META,
  type RecurringItem,
  type ScopeFilter,
} from '../types/finance';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const RecurringView: React.FC = () => {
  const {
    recurringItems,
    currency,
    privacyMode,
    togetherSpace,
    convertToBase,
    markRecurringPaid,
    deleteTransaction,
  } = useFinance();
  const {showToast} = useToast();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [monthKey, setMonthKey] = useState(getCurrentMonthKey());
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RecurringItem | null>(null);
  const [payingId, setPayingId] = useState<string | null>(null);

  const todayISO = getTodayISO();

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
    let dueSoonCount = 0;

    const plus7 = new Date();
    plus7.setDate(plus7.getDate() + 7);
    const plus7ISO = `${plus7.getFullYear()}-${String(plus7.getMonth() + 1).padStart(2, '0')}-${String(plus7.getDate()).padStart(2, '0')}`;

    for (const item of filtered) {
      if (item.status !== 'active') continue;
      const mult = RECURRING_CADENCE_META[item.cadence].monthlyMultiplier;
      const baseAmt = convertToBase(item.amount, item.currency) * mult;
      if (item.type === 'expense') monthlyBills += baseAmt;
      else monthlyIncome += baseAmt;
      if (item.nextDueDate <= plus7ISO) dueSoonCount += 1;
    }

    return {
      monthlyBills,
      annualBills: monthlyBills * 12,
      monthlyIncome,
      dueSoonCount,
    };
  }, [filtered, convertToBase]);

  const sections = useMemo(() => {
    const plus7 = new Date();
    plus7.setDate(plus7.getDate() + 7);
    const plus7ISO = `${plus7.getFullYear()}-${String(plus7.getMonth() + 1).padStart(2, '0')}-${String(plus7.getDate()).padStart(2, '0')}`;

    const dueSoon: RecurringItem[] = [];
    const active: RecurringItem[] = [];
    const paused: RecurringItem[] = [];

    for (const item of filtered) {
      if (item.status === 'paused') paused.push(item);
      else if (item.nextDueDate <= plus7ISO) dueSoon.push(item);
      else active.push(item);
    }
    return {dueSoon, active, paused};
  }, [filtered]);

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

  const handleMarkPaid = async (item: RecurringItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (payingId) return;
    setPayingId(item.id);
    try {
      const loggedTx = await markRecurringPaid(item);
      showToast(
        `${item.type === 'income' ? 'Logged' : 'Marked paid'}: ${item.title}`,
        loggedTx
          ? {
              tone: 'success',
              actionLabel: 'Undo',
              onAction: async () => {
                await deleteTransaction(loggedTx);
                showToast(`Undid ${item.title}`);
              },
            }
          : {tone: 'success'}
      );
    } finally {
      setPayingId(null);
    }
  };

  const renderRow = (item: RecurringItem) => {
    const overdue = item.status === 'active' && item.nextDueDate < todayISO;
    const isIncome = item.type === 'income';
    const rowMeta = [
      RECURRING_CADENCE_META[item.cadence].shortLabel,
      item.paymentHandling === 'auto' ? 'Auto-deduct' : 'Manual',
      overdue
        ? `Overdue (${formatShortDate(item.nextDueDate)})`
        : `Due ${formatShortDate(item.nextDueDate)} (${formatRelativeDate(item.nextDueDate)})`,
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
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 px-4 sm:px-5 py-3.5 hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B] transition"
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
            className={`icon-squircle mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
              item.status === 'paused'
                ? 'bg-[#F1F0F6] dark:bg-[#1C192B] text-[#738291] dark:text-[#6E7E8F]'
                : overdue
                  ? 'bg-[#FDECEF] dark:bg-[#351820] text-[#C84050] dark:text-[#F87D8A]'
                  : isIncome
                    ? 'bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                    : 'bg-[#EBF3FB] dark:bg-[#16293B] text-[#2563A8] dark:text-[#75B4F8]'
            }`}
          >
            {item.status === 'paused' ? (
              <PauseCircle className="h-4.5 w-4.5" />
            ) : (
              <Repeat className="h-4.5 w-4.5" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p
              dir="auto"
              title={item.title}
              className="line-clamp-2 break-words text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
            >
              {item.title}
            </p>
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
            className={`text-sm font-semibold tabular-nums whitespace-nowrap ${
              isIncome
                ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                : 'text-[#111820] dark:text-[#F1F5F9]'
            }`}
          >
            {isIncome ? '+' : '−'}
            {formatCurrency(item.amount, item.currency, {masked: privacyMode})}
          </span>

          {item.status === 'active' && (
            <button
              type="button"
              disabled={payingId === item.id}
              onClick={(e) => handleMarkPaid(item, e)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-transparent bg-[#F1F0F6] dark:bg-[#1C192B] px-3.5 text-xs font-medium text-[#4C4E63] dark:text-[#DDDCEB] hover:bg-[#E7E5F2] dark:hover:bg-[#262338] disabled:opacity-50 transition whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {payingId === item.id ? 'Logging…' : isIncome ? 'Log Received' : 'Mark Paid'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="hidden lg:block text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-[#111820] dark:text-[#F1F5F9]">
            Recurring
          </h1>
          <p className="lg:mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Bills, subscriptions, and scheduled income with one-tap payment logging
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          <div className="surface-card grid grid-cols-2 sm:inline-flex rounded-2xl p-1">
            <button
              type="button"
              onClick={() => {
                if (viewMode !== 'list') triggerHaptic('selection');
                setViewMode('list');
              }}
              className={`relative inline-flex min-h-[38px] items-center justify-center rounded-xl px-3 text-xs font-medium transition-colors duration-150 ${
                viewMode === 'list'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
                <List className="h-3.5 w-3.5" />
                List
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (viewMode !== 'calendar') triggerHaptic('selection');
                setViewMode('calendar');
              }}
              className={`relative inline-flex min-h-[38px] items-center justify-center rounded-xl px-3 text-xs font-medium transition-colors duration-150 ${
                viewMode === 'calendar'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
                <CalendarIcon className="h-3.5 w-3.5" />
                Calendar
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 min-w-0">
            {togetherSpace && (
              <SelectDropdown
                variant="toolbar"
                ariaLabel="Filter recurring items by scope"
                value={scopeFilter}
                onChange={(val) => setScopeFilter(val as ScopeFilter)}
                active={scopeFilter !== 'all'}
                align="right"
                menuMinWidth={175}
                options={[
                  {value: 'all', label: 'Combined'},
                  {value: 'mine', label: 'Mine'},
                  {value: 'together', label: togetherSpace.name},
                ]}
                className="min-h-[44px] flex-1 min-w-0 sm:flex-none rounded-2xl text-xs"
              />
            )}

            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
              className="btn-primary inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-medium transition"
            >
              <Plus className="h-4 w-4 shrink-0" />
              Add Recurring
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="surface-hero rounded-[28px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Monthly Bills Run Rate</p>
          <p
            title={privacyMode ? undefined : formatCurrency(summary.monthlyBills, currency)}
            className="mt-1.5 text-[clamp(1rem,4vw,1.25rem)] xl:text-2xl font-semibold tracking-[-0.025em] tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate"
          >
            <span className="xl:hidden">
              {formatCurrency(summary.monthlyBills, currency, {
                compact: Math.abs(summary.monthlyBills) >= 100_000,
                masked: privacyMode,
              })}
            </span>
            <span className="hidden xl:inline">
              {formatCurrency(summary.monthlyBills, currency, {masked: privacyMode})}
            </span>
          </p>
        </div>
        <div className="surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">12-Month Commitment</p>
          <p
            title={privacyMode ? undefined : formatCurrency(summary.annualBills, currency)}
            className="mt-1.5 text-[clamp(1rem,4vw,1.25rem)] xl:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-[#111820] dark:text-[#F1F5F9] truncate"
          >
            <span className="xl:hidden">
              {formatCurrency(summary.annualBills, currency, {
                compact: Math.abs(summary.annualBills) >= 100_000,
                masked: privacyMode,
              })}
            </span>
            <span className="hidden xl:inline">
              {formatCurrency(summary.annualBills, currency, {masked: privacyMode})}
            </span>
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1 surface-card rounded-[24px] p-4 sm:p-5 min-w-0">
          <p className="text-xs font-medium text-[#738291] dark:text-[#6E7E8F]">Due Within 7 Days</p>
          <p className="mt-1.5 text-lg sm:text-2xl font-semibold tracking-[-0.02em] tabular-nums text-brand-ink">
            {summary.dueSoonCount}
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
        <div className="space-y-5">
          {sections.dueSoon.length > 0 && (
            <section className="surface-card rounded-[28px] overflow-hidden">
              <div className="px-5 py-3 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#0F0D18]">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#C84050] dark:text-[#F87D8A]">
                  Overdue &amp; Due Soon ({sections.dueSoon.length})
                </h2>
              </div>
              <div className="list-inset">
                {sections.dueSoon.map(renderRow)}
              </div>
            </section>
          )}

          {sections.active.length > 0 && (
            <section className="surface-card rounded-[28px] overflow-hidden">
              <div className="px-5 py-3 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#0F0D18]">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9AA8B6]">
                  Active Schedules ({sections.active.length})
                </h2>
              </div>
              <div className="list-inset">
                {sections.active.map(renderRow)}
              </div>
            </section>
          )}

          {sections.paused.length > 0 && (
            <section className="surface-card rounded-[28px] overflow-hidden">
              <div className="px-5 py-3 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#0F0D18]">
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
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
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
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E0EC] dark:border-[#262338] text-[#4E5D6C] dark:text-[#9AA8B6] hover:bg-[#F1F0F6] dark:hover:bg-[#1C192B] transition"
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
                    className={`min-h-[50px] sm:min-h-[82px] rounded-xl sm:rounded-2xl border p-1 sm:p-1.5 flex flex-col justify-between sm:justify-start gap-1 transition ${
                      isSelected
                        ? 'border-brand-ink bg-[#E6E6FA] dark:bg-[#21203B] sm:border-[#111820]/[0.06] sm:dark:border-white/[0.06] sm:bg-[#F8F7FC] sm:dark:bg-[#0F0D18]'
                        : isToday
                          ? 'border-brand-ink/55 bg-[#F8F6FF] dark:bg-[#1B1533]'
                          : 'border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#0F0D18]'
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
                        isSelected || isToday ? 'text-brand-ink font-semibold' : 'text-[#738291] dark:text-[#6E7E8F]'
                      }`}
                    >
                      {cell.day}
                    </button>

                    <div className="hidden sm:flex flex-col gap-1">
                      {cell.items.slice(0, 2).map((item) => (
                        <button
                          key={`${item.scope ?? 'mine'}_${item.id}`}
                          type="button"
                          title={item.title}
                          onClick={() => {
                            setEditing(item);
                            setModalOpen(true);
                          }}
                          className={`truncate rounded-lg px-1.5 py-0.5 text-left text-[10px] font-medium ${
                            item.type === 'income'
                              ? 'bg-[#EAF5F0] dark:bg-[#132C23] text-[#1F7A5A] dark:text-[#4ADEA8]'
                              : 'bg-[#FDECEF] dark:bg-[#351820] text-[#C84050] dark:text-[#F87D8A]'
                          }`}
                        >
                          {item.title}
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
                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#111820]/[0.06] dark:border-white/[0.06] bg-[#F8F7FC] dark:bg-[#0F0D18]">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4E5D6C] dark:text-[#9AA8B6]">
                      {selectedDay !== null
                        ? `${new Date(`${monthKey}-${String(selectedDay).padStart(2, '0')}T00:00:00`).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'})} (${itemsToShow.length})`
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
