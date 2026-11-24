import React, { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  subMonths,
} from 'date-fns';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import {
  type Account,
  type CurrencyCode,
  type Transaction,
} from '../db';
import { convertCurrency } from '../services/fx';
import { LedgerFeed } from './LedgerFeed';
import { SegmentedControl } from './SegmentedControl';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { cn, formatCurrency, getCurrencyMeta } from '../lib/utils';

interface TransactionsHeatmapPanelProps {
  transactions: Transaction[];
  accounts: Account[];
  displayCurrency: CurrencyCode;
  usdToPhp: number;
  selectedAccountId: string | null;
  onSelectAccount: (accountId: string | null) => void;
  onOpenManualModal: () => void;
}

const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function formatCalendarCompact(amount: number, currency: CurrencyCode): string {
  const abs = Math.abs(amount);
  const { symbol } = getCurrencyMeta(currency);
  if (abs >= 1_000_000) {
    return `${symbol}${(abs / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1_000) {
    return `${symbol}${(abs / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${symbol}${Math.round(abs)}`;
}

export const TransactionsHeatmapPanel: React.FC<
  TransactionsHeatmapPanelProps
> = ({
  transactions,
  accounts,
  displayCurrency,
  usdToPhp,
  selectedAccountId,
  onSelectAccount,
  onOpenManualModal,
}) => {
  const [cursorMonth, setCursorMonth] = useState<Date>(() =>
    startOfMonth(new Date())
  );
  const [selectedDay, setSelectedDay] = useState<Date | null>(() => new Date());
  const [scope, setScope] = useState<'all' | 'personal' | 'shared'>('all');

  const accountMap = useMemo(() => {
    const map = new Map<string, Account>();
    accounts.forEach((a) => map.set(a.id, a));
    return map;
  }, [accounts]);

  const scopedTransactions = useMemo(() => {
    if (scope === 'all') return transactions;
    return transactions.filter((tx) => {
      const src = accountMap.get(tx.sourceAccountId);
      const isShared = Boolean(src?.isShared);
      return scope === 'shared' ? isShared : !isShared;
    });
  }, [transactions, scope, accountMap]);

  const monthStats = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    const dailyTotals = new Map<
      string,
      { inflow: number; outflow: number; count: number; categories: Map<string, number> }
    >();

    scopedTransactions.forEach((tx) => {
      const parsed = parseISO(tx.date);
      if (Number.isNaN(parsed.getTime()) || !isSameMonth(parsed, cursorMonth)) {
        return;
      }
      const amt = convertCurrency(
        tx.amount,
        tx.currency,
        displayCurrency,
        usdToPhp
      );
      const dayKey = format(parsed, 'yyyy-MM-dd');
      const existing = dailyTotals.get(dayKey) || {
        inflow: 0,
        outflow: 0,
        count: 0,
        categories: new Map<string, number>(),
      };

      if (tx.type === 'income') {
        inflow += amt;
        existing.inflow += amt;
      } else if (tx.type === 'expense') {
        outflow += amt;
        existing.outflow += amt;
        existing.categories.set(
          tx.category,
          (existing.categories.get(tx.category) || 0) + amt
        );
      }
      existing.count += 1;
      dailyTotals.set(dayKey, existing);
    });

    return {
      inflow,
      outflow,
      net: inflow - outflow,
      dailyTotals,
    };
  }, [scopedTransactions, cursorMonth, displayCurrency, usdToPhp]);

  const calendarDays = useMemo(() => {
    const start = startOfMonth(cursorMonth);
    const end = endOfMonth(cursorMonth);
    const days = eachDayOfInterval({ start, end });
    // Monday-first grid offset
    const offset = (start.getDay() + 6) % 7;
    return { days, offset };
  }, [cursorMonth]);

  const selectedDayInfo = useMemo(() => {
    if (!selectedDay) return null;
    const key = format(selectedDay, 'yyyy-MM-dd');
    const summary = monthStats.dailyTotals.get(key);
    const catBreakdown = summary
      ? Array.from(summary.categories.entries()).sort((a, b) => b[1] - a[1])
      : [];
    return {
      key,
      label: format(selectedDay, 'EEE, MMM d'),
      inflow: summary?.inflow || 0,
      outflow: summary?.outflow || 0,
      count: summary?.count || 0,
      catBreakdown,
    };
  }, [selectedDay, monthStats.dailyTotals]);

  const thresholdHeavy = convertCurrency(3000, 'PHP', displayCurrency, usdToPhp);
  const thresholdMid = convertCurrency(800, 'PHP', displayCurrency, usdToPhp);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Transactions Ledger
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--primary-fixed)] text-[var(--on-primary-fixed)] text-[11px] font-semibold">
              Live Sync
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-0.5">
            Track where your money goes across Philippine banks, e-wallets, and
            cards.
          </p>
        </div>

        <SegmentedControl
          value={scope}
          onChange={setScope}
          ariaLabel="Transaction ownership scope"
          itemClassName="text-xs py-1! px-3! font-semibold"
          options={[
            { value: 'all', label: 'All Accounts' },
            { value: 'personal', label: 'Mine' },
            { value: 'shared', label: 'Shared' },
          ]}
        />
      </div>

      {/* Stitch 3-Metric Summary Strip */}
      <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xs ring-0 p-0">
        <CardContent className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--border-subtle)] p-0">
          <div className="p-5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                Net Cash Flow
              </span>
              <span className="size-7 rounded-lg bg-[var(--surface-container)] text-[var(--brand-primary)] flex items-center justify-center">
                <TrendingUp className="size-4" />
              </span>
            </div>
            <div
              className={cn(
                'text-2xl font-bold tracking-tight tabular-nums',
                monthStats.net >= 0
                  ? 'text-[var(--brand-primary)]'
                  : 'text-[var(--debt-rose)]'
              )}
            >
              {formatCurrency(monthStats.net, displayCurrency, {
                showSign: true,
              })}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              {format(cursorMonth, 'MMMM yyyy')} balance delta
            </div>
          </div>

          <div className="p-5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                Total Inflow
              </span>
              <span className="size-7 rounded-lg bg-[var(--primary-fixed)] text-[var(--on-primary-fixed)] flex items-center justify-center">
                <ArrowDownLeft className="size-4" />
              </span>
            </div>
            <div className="text-2xl font-bold tracking-tight text-[var(--brand-primary)] tabular-nums">
              +{formatCurrency(monthStats.inflow, displayCurrency)}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Payroll, transfers in &amp; yields
            </div>
          </div>

          <div className="p-5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
                Total Outflow
              </span>
              <span className="size-7 rounded-lg bg-[var(--debt-rose-bg)] text-[var(--debt-rose)] flex items-center justify-center">
                <ArrowUpRight className="size-4" />
              </span>
            </div>
            <div className="text-2xl font-bold tracking-tight text-[var(--debt-rose)] tabular-nums">
              -{formatCurrency(monthStats.outflow, displayCurrency)}
            </div>
            <div className="text-xs text-[var(--text-muted)]">
              Daily avg:{' '}
              {formatCurrency(
                monthStats.outflow /
                  Math.max(1, new Date().getDate()),
                displayCurrency
              )}
              /day
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Split Master-Detail: Chronological Ledger (Left) + Cash Heatmap Calendar (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7">
          <LedgerFeed
            transactions={scopedTransactions}
            accounts={accounts}
            displayCurrency={displayCurrency}
            usdToPhp={usdToPhp}
            selectedAccountId={selectedAccountId}
            onSelectAccount={onSelectAccount}
            onOpenManualModal={onOpenManualModal}
          />
        </div>

        <div className="xl:col-span-5 space-y-4">
          <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xs ring-0">
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarDays className="size-4 text-[var(--brand-primary)]" />
                  <h2 className="font-semibold text-base text-[var(--text-primary)]">
                    {format(cursorMonth, 'MMMM yyyy')}
                  </h2>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-xs"
                    aria-label="Previous calendar month"
                    onClick={() =>
                      setCursorMonth((m) => subMonths(m, 1))
                    }
                    className="rounded-lg"
                  >
                    <ChevronLeft className="size-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      const now = new Date();
                      setCursorMonth(startOfMonth(now));
                      setSelectedDay(now);
                    }}
                    className="rounded-lg font-semibold"
                  >
                    Today
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-xs"
                    aria-label="Next calendar month"
                    onClick={() =>
                      setCursorMonth((m) => addMonths(m, 1))
                    }
                    className="rounded-lg"
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--text-muted)]">
                {WEEKDAY_LABELS.map((wd, idx) => (
                  <div key={`${wd}-${idx}`} className="py-1">
                    {wd}
                  </div>
                ))}
              </div>

              {/* Heatmap Day Cells */}
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: calendarDays.offset }).map((_, i) => (
                  <div key={`blank-${i}`} className="h-12" />
                ))}
                {calendarDays.days.map((day) => {
                  const key = format(day, 'yyyy-MM-dd');
                  const data = monthStats.dailyTotals.get(key);
                  const isSelected = selectedDay
                    ? isSameDay(day, selectedDay)
                    : false;
                  const outflow = data?.outflow || 0;
                  const inflow = data?.inflow || 0;

                  const toneClass =
                    outflow >= thresholdHeavy
                      ? 'bg-[var(--debt-rose-bg)] text-[var(--debt-rose)] border-[var(--debt-rose)]/30'
                      : outflow >= thresholdMid
                      ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25'
                      : inflow > 0
                      ? 'bg-[var(--brand-tint)] text-[var(--brand-primary)] border-[var(--brand-primary)]/25'
                      : outflow > 0
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20'
                      : 'bg-[var(--bg-elevated)]/60 text-[var(--text-primary)] border-transparent';

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      title={
                        outflow > 0
                          ? `Outflow: -${formatCurrency(outflow, displayCurrency)}`
                          : inflow > 0
                          ? `Inflow: +${formatCurrency(inflow, displayCurrency)}`
                          : format(day, 'MMM d, yyyy')
                      }
                      className={cn(
                        'h-12 rounded-xl border overflow-hidden px-0.5 flex flex-col items-center justify-center gap-0.5 text-xs transition-all touch-manipulation',
                        toneClass,
                        isSelected &&
                          'ring-2 ring-[var(--brand-primary)] font-bold'
                      )}
                    >
                      <span className="tabular-nums leading-none">
                        {format(day, 'd')}
                      </span>
                      {outflow > 0 ? (
                        <span className="text-[9px] font-semibold tabular-nums leading-none truncate max-w-full">
                          -{formatCalendarCompact(outflow, displayCurrency)}
                        </span>
                      ) : inflow > 0 ? (
                        <span className="text-[9px] font-semibold tabular-nums leading-none truncate max-w-full">
                          +{formatCalendarCompact(inflow, displayCurrency)}
                        </span>
                      ) : (
                        <span className="text-[9px] opacity-30 leading-none">
                          ·
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-emerald-500" />
                  Low / Inflow
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-sky-500" />
                  Moderate (~₱1k)
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[var(--debt-rose)]" />
                  Heavy (&gt;₱3k)
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Selected Day Burn Details */}
          {selectedDayInfo && (
            <Card className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xs ring-0">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[var(--text-primary)]">
                      Selected: {selectedDayInfo.label}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {selectedDayInfo.count === 0
                        ? 'No recorded activity on this date.'
                        : `${selectedDayInfo.count} recorded movement(s)`}
                    </div>
                  </div>
                  <div className="text-right tabular-nums text-xs">
                    {selectedDayInfo.outflow > 0 && (
                      <div className="font-bold text-[var(--debt-rose)]">
                        -{formatCurrency(selectedDayInfo.outflow, displayCurrency)}
                      </div>
                    )}
                    {selectedDayInfo.inflow > 0 && (
                      <div className="font-bold text-[var(--brand-primary)]">
                        +{formatCurrency(selectedDayInfo.inflow, displayCurrency)}
                      </div>
                    )}
                  </div>
                </div>

                {selectedDayInfo.catBreakdown.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {selectedDayInfo.catBreakdown.map(([cat, amt]) => {
                      const pct = Math.round(
                        (amt / Math.max(0.01, selectedDayInfo.outflow)) * 100
                      );
                      return (
                        <div key={cat} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[var(--text-primary)]">
                              {cat}
                            </span>
                            <span className="tabular-nums text-[var(--text-secondary)]">
                              {formatCurrency(amt, displayCurrency)} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--brand-primary)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};
