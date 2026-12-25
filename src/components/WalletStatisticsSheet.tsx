import React, {useMemo, useState} from 'react';
import {SheetModal} from './SheetModal';
import {MoneyText} from './MoneyText';
import {
  computeEstimatedNetInterest,
  computeWalletCategoryDistribution,
  computeWalletMonthlyNetFlow,
  computeWalletRestOfMonthCashflow,
  computeWalletSevenDayActivity,
} from '../lib/walletStats';
import {formatCurrency, getCurrentMonthKey} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {
  CATEGORY_COLOR_META,
  type Account,
  type BudgetCategory,
  type RecurringItem,
  type Transaction,
} from '../types/finance';

interface WalletStatisticsSheetProps {
  open: boolean;
  account: Account | null;
  transactions: Transaction[];
  categories: BudgetCategory[];
  recurringItems: RecurringItem[];
  privacyMode: boolean;
  onClose: () => void;
}

const SLICE_HEX_COLORS: Record<string, string> = {
  sage: '#3D9A73',
  sky: '#3B82F6',
  amber: '#D97706',
  rose: '#E11D48',
  indigo: '#7C6CE6',
  teal: '#14B8A6',
  slate: '#64748B',
  plum: '#A855F7',
  coral: '#F97316',
  emerald: '#10B981',
  cyan: '#06B6D4',
  violet: '#8B5CF6',
  magenta: '#DB2777',
  ochre: '#CA8A04',
  olive: '#65A30D',
  cobalt: '#2563EB',
};

export const WalletStatisticsSheet: React.FC<WalletStatisticsSheetProps> = ({
  open,
  account,
  transactions,
  categories,
  recurringItems,
  privacyMode,
  onClose,
}) => {
  const [distMode, setDistMode] = useState<'expense' | 'income'>('expense');
  const currentMonth = useMemo(() => getCurrentMonthKey(), []);

  const distribution = useMemo(() => {
    if (!account) return {mode: distMode, total: 0, slices: [], txCount: 0};
    const monthDist = computeWalletCategoryDistribution({
      accountId: account.id,
      transactions,
      categories,
      mode: distMode,
      monthKey: currentMonth,
    });
    // Fall back to all-time wallet history if current month has 0 entries in this mode
    if (monthDist.txCount > 0) return monthDist;
    return computeWalletCategoryDistribution({
      accountId: account.id,
      transactions,
      categories,
      mode: distMode,
    });
  }, [account, transactions, categories, distMode, currentMonth]);

  const restOfMonth = useMemo(() => {
    if (!account) return {expectedIn: 0, expectedOut: 0, inCount: 0, outCount: 0};
    return computeWalletRestOfMonthCashflow({
      accountId: account.id,
      recurringItems,
    });
  }, [account, recurringItems]);

  const sevenDayBars = useMemo(() => {
    if (!account) return [];
    return computeWalletSevenDayActivity({
      accountId: account.id,
      transactions,
    });
  }, [account, transactions]);

  const monthlyNet = useMemo(() => {
    if (!account) {
      return {
        monthKey: currentMonth,
        inflow: 0,
        outflow: 0,
        net: 0,
        direction: 'in' as const,
        inflowRatio: 0.5,
      };
    }
    return computeWalletMonthlyNetFlow({
      accountId: account.id,
      transactions,
      monthKey: currentMonth,
    });
  }, [account, transactions, currentMonth]);

  const maxBarActivity = useMemo(
    () => Math.max(1, ...sevenDayBars.map((b) => b.totalActivity)),
    [sevenDayBars]
  );

  const estimatedInterest = useMemo(
    () => (account ? computeEstimatedNetInterest(account.balance, account.interestRatePa) : null),
    [account]
  );

  if (!account) return null;

  const cur = account.currency;
  const donutRadius = 30;
  const donutCirc = 2 * Math.PI * donutRadius;
  const hasMonthlyFlow = monthlyNet.inflow > 0 || monthlyNet.outflow > 0;
  const inflowDash = hasMonthlyFlow ? donutCirc * monthlyNet.inflowRatio : donutCirc * 0.5;

  return (
    <SheetModal
      open={open}
      onClose={onClose}
      title="Wallet Summary"
      subtitle={`Spending, income, and upcoming bills for ${account.name}`}
      maxWidthClass="sm:max-w-lg"
    >
      <div data-wallet-stats-sheet className="space-y-3.5 pb-2">
        {/* Card 1: Expense / Income Category Distribution */}
        <section
          data-wallet-stats-distribution
          className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Distribution type"
              className="inline-flex rounded-xl bg-[#EAE7F5] dark:bg-[#131314] p-0.5 gap-0.5"
            >
              <button
                type="button"
                role="tab"
                data-wallet-stats-tab="expense"
                aria-selected={distMode === 'expense'}
                onClick={() => {
                  triggerHaptic('selection');
                  setDistMode('expense');
                }}
                className={`min-h-[30px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  distMode === 'expense'
                    ? 'bg-white dark:bg-[var(--surface-elevated)] text-cf-neg shadow-xs'
                    : 'text-[#5B586B] dark:text-[#8E8F94]'
                }`}
              >
                Expense
              </button>
              <button
                type="button"
                role="tab"
                data-wallet-stats-tab="income"
                aria-selected={distMode === 'income'}
                onClick={() => {
                  triggerHaptic('selection');
                  setDistMode('income');
                }}
                className={`min-h-[30px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                  distMode === 'income'
                    ? 'bg-white dark:bg-[var(--surface-elevated)] text-cf-pos shadow-xs'
                    : 'text-[#5B586B] dark:text-[#8E8F94]'
                }`}
              >
                Income
              </button>
            </div>

            <p
              className={`text-sm font-semibold tabular-nums ${
                distMode === 'income' ? 'text-cf-pos' : 'text-[#111820] dark:text-[#F2F2F3]'
              }`}
            >
              <MoneyText
                value={formatCurrency(distribution.total, cur, {masked: privacyMode})}
              />
            </p>
          </div>

          {distribution.slices.length === 0 ? (
            <p className="py-2 text-xs text-[#6E6C7A] dark:text-[#8E8F94]">
              No {distMode} entries logged on {account.name} yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {/* Proportional Stacked Bar */}
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#E5E3F0] dark:bg-[#232426] gap-[2px]">
                {distribution.slices.map((slice) => (
                  <div
                    key={slice.id}
                    title={`${slice.name}: ${slice.percent}%`}
                    style={{
                      width: `${Math.max(4, slice.percent)}%`,
                      backgroundColor: SLICE_HEX_COLORS[slice.color] ?? '#7C6CE6',
                    }}
                    className="h-full first:rounded-l-full last:rounded-r-full"
                  />
                ))}
              </div>

              {/* Clean Wrapped Dot Legend */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                {distribution.slices.map((slice) => {
                  const tone = CATEGORY_COLOR_META[slice.color] ?? CATEGORY_COLOR_META.slate;
                  return (
                    <span
                      key={slice.id}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4E5D6C] dark:text-[#C4C4CC]"
                    >
                      <span
                        aria-hidden="true"
                        style={{backgroundColor: SLICE_HEX_COLORS[slice.color] ?? '#7C6CE6'}}
                        className={`h-2 w-2 rounded-full shrink-0 ${tone.bg ? '' : ''}`}
                      />
                      <span className="truncate max-w-[120px]">{slice.name}</span>
                      <span className="tabular-nums font-semibold text-[#111820] dark:text-[#F2F2F3]">
                        {slice.percent}%
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Optional Card 4: Display-Only Estimated Interest (when interestRatePa > 0) */}
        {estimatedInterest && (
          <section
            data-wallet-stats-interest
            className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-3.5 sm:p-4 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F2F2F3]">
                Estimated Interest
              </p>
              <span className="text-[11px] font-medium tabular-nums text-brand-ink">
                {estimatedInterest.ratePa}% p.a.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.06] dark:border-white/[0.06] px-3 py-2.5">
                <p className="text-[11px] font-medium text-[#6E6C7A] dark:text-[#9A9AA3]">
                  Est. monthly
                </p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-cf-pos">
                  +<MoneyText value={formatCurrency(estimatedInterest.netMonthly, cur, {masked: privacyMode})} />
                </p>
              </div>
              <div className="rounded-xl bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.06] dark:border-white/[0.06] px-3 py-2.5">
                <p className="text-[11px] font-medium text-[#6E6C7A] dark:text-[#9A9AA3]">
                  Est. yearly
                </p>
                <p className="mt-0.5 text-sm font-semibold tabular-nums text-cf-pos">
                  +<MoneyText value={formatCurrency(estimatedInterest.netYearly, cur, {masked: privacyMode})} />
                </p>
              </div>
            </div>

            <p className="text-[10.5px] text-[#6E6C7A] dark:text-[#8E8F94]">
              {estimatedInterest.ratePa}% p.a. · Net after 20% tax · Estimate only
            </p>
          </section>
        )}

        {/* Card 2: Rest of Month Expected Cashflow */}
        <section
          data-wallet-stats-expected
          className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-3.5 sm:p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#111820] dark:text-[#F2F2F3]">
              Rest of Month
            </p>
            <span className="text-[11px] text-[#6E6C7A] dark:text-[#8E8F94]">
              Upcoming
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.06] dark:border-white/[0.06] px-3 py-2.5">
              <p className="text-[11px] font-medium text-[#6E6C7A] dark:text-[#9A9AA3]">
                Expected In
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-cf-pos">
                +<MoneyText value={formatCurrency(restOfMonth.expectedIn, cur, {masked: privacyMode})} />
              </p>
            </div>
            <div className="rounded-xl bg-white dark:bg-[var(--surface-card)] border border-[#15102A]/[0.06] dark:border-white/[0.06] px-3 py-2.5">
              <p className="text-[11px] font-medium text-[#6E6C7A] dark:text-[#9A9AA3]">
                Expected Out
              </p>
              <p className="mt-0.5 text-sm font-semibold tabular-nums text-cf-neg">
                −<MoneyText value={formatCurrency(restOfMonth.expectedOut, cur, {masked: privacyMode})} />
              </p>
            </div>
          </div>
        </section>

        {/* Row 3: 2-Column Visual Summary (7-Day Activity + Monthly Net Donut) */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* Left: 7-Day Activity Bar Chart */}
          <section
            data-wallet-stats-7day
            className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-3.5 flex flex-col justify-between gap-3"
          >
            <div>
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F2F2F3]">
                7-Day Activity
              </p>
              <p className="text-[10.5px] text-[#6E6C7A] dark:text-[#8E8F94]">
                Last 7 days
              </p>
            </div>

            <div className="flex items-end justify-between gap-1.5 h-[76px] pt-2">
              {sevenDayBars.map((bar) => {
                const heightPct =
                  bar.totalActivity > 0
                    ? Math.max(14, Math.round((bar.totalActivity / maxBarActivity) * 100))
                    : 8;
                const isMostlyIn = bar.inflow > bar.outflow && bar.inflow > 0;
                return (
                  <div
                    key={bar.date}
                    title={`${bar.date}: ${formatCurrency(bar.totalActivity, cur, {masked: privacyMode})}`}
                    className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end"
                  >
                    <div className="w-full max-w-[14px] flex-1 flex items-end justify-center">
                      <div
                        style={{transform: `scaleY(${(heightPct / 100).toFixed(3)})`}}
                        className={`w-full h-full origin-bottom rounded-full transition-[transform,background-color] duration-200 ${
                          bar.totalActivity === 0
                            ? 'bg-[#E2DFEE] dark:bg-white/[0.08]'
                            : isMostlyIn
                              ? 'bg-[var(--cf-pos)]'
                              : 'bg-[var(--brand-500)] dark:bg-[#B8AAFA]'
                        }`}
                      />
                    </div>
                    <span className="text-[10px] font-medium text-[#6E6C7A] dark:text-[#8E8F94] leading-none">
                      {bar.weekdayLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right: Circular Net In / Net Out Donut Ring */}
          <section
            data-wallet-stats-net-ring
            className="rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#F8F7FC] dark:bg-[var(--surface-input)] p-3.5 flex flex-col justify-between gap-2"
          >
            <div>
              <p className="text-xs font-semibold text-[#111820] dark:text-[#F2F2F3]">
                {monthlyNet.direction === 'in' ? 'Net In' : 'Net Out'}
              </p>
              <p className="text-[10.5px] text-[#6E6C7A] dark:text-[#8E8F94]">
                This month
              </p>
            </div>

            <div className="flex flex-col items-center justify-center gap-1.5">
              <div className="relative h-[74px] w-[74px] flex items-center justify-center">
                <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden="true">
                  <circle
                    cx="38"
                    cy="38"
                    r={donutRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="7"
                    className={
                      hasMonthlyFlow
                        ? 'text-[var(--cf-neg)]/80'
                        : 'text-[#E2DFEE] dark:text-white/[0.08]'
                    }
                  />
                  {hasMonthlyFlow && (
                    <circle
                      cx="38"
                      cy="38"
                      r={donutRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={`${inflowDash} ${donutCirc}`}
                      className="text-[var(--cf-pos)]"
                    />
                  )}
                </svg>
                <span
                  className={`absolute text-[10px] font-semibold tabular-nums ${
                    monthlyNet.direction === 'in' ? 'text-cf-pos' : 'text-cf-neg'
                  }`}
                >
                  {monthlyNet.direction === 'in' ? 'In' : 'Out'}
                </span>
              </div>

              <p
                className={`text-xs sm:text-sm font-semibold tabular-nums text-center whitespace-nowrap ${
                  monthlyNet.direction === 'in' ? 'text-cf-pos' : 'text-cf-neg'
                }`}
              >
                {monthlyNet.net >= 0 ? '+' : '−'}
                <MoneyText
                  value={formatCurrency(Math.abs(monthlyNet.net), cur, {
                    compact: Math.abs(monthlyNet.net) >= 1_000_000,
                    masked: privacyMode,
                  })}
                />
              </p>
            </div>
          </section>
        </div>
      </div>
    </SheetModal>
  );
};
