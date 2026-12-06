import React, {useMemo, useState} from 'react';
import {
  EChartsAreaChart,
  type ChartConfig,
} from '@/components/evilcharts/charts/echarts-area-chart';
import {EChartsBarChart} from '@/components/evilcharts/charts/echarts-bar-chart';
import {EChartsComposedChart} from '@/components/evilcharts/charts/echarts-composed-chart';
import {EChartsLineChart} from '@/components/evilcharts/charts/echarts-line-chart';
import {EChartsPieChart} from '@/components/evilcharts/charts/echarts-pie-chart';
import {Gift} from '../components/icons';
import {DatePicker} from '../components/DatePicker';
import {SelectDropdown} from '../components/SelectDropdown';
import {useFinance} from '../context/FinanceContext';
import {computeCashbackSummary, isExcludedFromCashflow} from '../lib/financeMetrics';
import {
  buildAxisTooltipOption,
  buildPieTooltipOption,
  buildYAxisOption,
  CHART_FONT_FAMILY,
} from '../lib/chartHelpers';
import {buildAccountSelectGroups} from '../lib/selectOptions';
import {
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
  getCurrentMonthKey,
  getTodayISO,
  shiftMonthKey,
} from '../lib/format';
import {triggerHaptic} from '../lib/haptics';
import {CATEGORY_COLOR_META, type ScopeFilter} from '../types/finance';

type PeriodWindow = '1W' | '1M' | '3M' | '6M' | '1Y' | 'CUSTOM';

const PERIOD_OPTIONS: {key: PeriodWindow; label: string}[] = [
  {key: '1W', label: '1W'},
  {key: '1M', label: '1M'},
  {key: '3M', label: '3M'},
  {key: '6M', label: '6M'},
  {key: '1Y', label: '1Y'},
  {key: 'CUSTOM', label: 'Custom'},
];

const PERIOD_MONTHS: Record<'1M' | '3M' | '6M' | '1Y', number> = {
  '1M': 1,
  '3M': 3,
  '6M': 6,
  '1Y': 12,
};

function shiftDaysISO(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + deltaDays);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function daysBetweenISO(startISO: string, endISO: string): number {
  const [y1, m1, d1] = startISO.split('-').map(Number);
  const [y2, m2, d2] = endISO.split('-').map(Number);
  const a = new Date(y1 || 2026, (m1 || 1) - 1, d1 || 1);
  const b = new Date(y2 || 2026, (m2 || 1) - 1, d2 || 1);
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24)) + 1);
}

function enumerateDaysISO(startISO: string, endISO: string): string[] {
  const out: string[] = [];
  let cur = startISO;
  for (let i = 0; i < 60 && cur <= endISO; i++) {
    out.push(cur);
    cur = shiftDaysISO(cur, 1);
  }
  return out;
}

function enumerateMonths(startMonth: string, endMonth: string): string[] {
  const out: string[] = [];
  let cur = startMonth;
  for (let i = 0; i < 60 && cur <= endMonth; i++) {
    out.push(cur);
    cur = shiftMonthKey(cur, 1);
  }
  return out;
}

const PALETTE = ['#7A73C4', '#2E7FB5', '#C48228', '#B4B4F2', '#C84B59', '#288B90', '#9E56AC', '#5C6B7A'];

export const InsightsView: React.FC = () => {
  const {
    transactions,
    categories,
    accounts,
    recurringItems,
    currency,
    theme,
    privacyMode,
    togetherSpace,
    spaceMembers,
    convertToBase,
  } = useFinance();

  const [period, setPeriod] = useState<PeriodWindow>('3M');
  const todayISO = getTodayISO();
  const [customStart, setCustomStart] = useState<string>(() => shiftDaysISO(todayISO, -29));
  const [customEnd, setCustomEnd] = useState<string>(() => todayISO);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [mobileSection, setMobileSection] = useState<'spending' | 'cashflow' | 'upcoming'>('spending');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const currentMonth = getCurrentMonthKey();

  const {rangeStartISO, rangeEndISO, monthKeys, useDailyBuckets, periodLabel} = useMemo(() => {
    if (period === '1W') {
      const start = shiftDaysISO(todayISO, -6);
      return {
        rangeStartISO: start,
        rangeEndISO: todayISO,
        monthKeys: enumerateMonths(start.slice(0, 7), todayISO.slice(0, 7)),
        useDailyBuckets: true,
        periodLabel: '1W',
      };
    }
    if (period === 'CUSTOM') {
      const start = customStart <= customEnd ? customStart : customEnd;
      const end = customStart <= customEnd ? customEnd : customStart;
      const spanDays = daysBetweenISO(start, end);
      return {
        rangeStartISO: start,
        rangeEndISO: end,
        monthKeys: enumerateMonths(start.slice(0, 7), end.slice(0, 7)),
        useDailyBuckets: spanDays <= 45,
        periodLabel: `${formatShortDate(start)} – ${formatShortDate(end)}`,
      };
    }
    const count = PERIOD_MONTHS[period];
    const list: string[] = [];
    for (let i = count - 1; i >= 0; i--) {
      list.push(shiftMonthKey(currentMonth, -i));
    }
    const startISO = `${list[0]}-01`;
    const endISO = `${currentMonth}-31`;
    return {
      rangeStartISO: startISO,
      rangeEndISO: endISO,
      monthKeys: list,
      useDailyBuckets: false,
      periodLabel: period,
    };
  }, [period, todayISO, customStart, customEnd, currentMonth]);

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (isExcludedFromCashflow(t)) return false;
      if (t.date < rangeStartISO || t.date > rangeEndISO) return false;
      if (scopeFilter === 'mine' && t.scope === 'together') return false;
      if (scopeFilter === 'together' && t.scope !== 'together') return false;
      if (memberFilter !== 'all' && t.ownerId !== memberFilter) return false;
      if (accountFilter !== 'all' && t.accountId !== accountFilter) return false;
      return true;
    });
  }, [transactions, rangeStartISO, rangeEndISO, scopeFilter, memberFilter, accountFilter]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.name, CATEGORY_COLOR_META[c.color].hex));
    return map;
  }, [categories]);

  const periodCashback = useMemo(
    () => computeCashbackSummary(filteredTx, convertToBase, currency),
    [filteredTx, convertToBase, currency]
  );

  // 1. Spending Over Time (Cumulative curve across filtered dates)
  const cumulativeSpendingData = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const tx of filteredTx) {
      if (tx.type !== 'expense') continue;
      const amt = convertToBase(tx.amount, tx.currency ?? currency);
      byDate.set(tx.date, (byDate.get(tx.date) ?? 0) + amt);
    }
    const sortedDates = Array.from(byDate.keys()).sort();
    let running = 0;
    return sortedDates.map((d) => {
      running += byDate.get(d) ?? 0;
      return {date: formatShortDate(d), total: Math.round(running * 100) / 100};
    });
  }, [filteredTx, convertToBase, currency]);

  // 2. Category Breakdown Donut
  const categoryBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    let totalSpend = 0;
    for (const tx of filteredTx) {
      if (tx.type !== 'expense') continue;
      const amt = convertToBase(tx.amount, tx.currency ?? currency);
      totals.set(tx.categoryName, (totals.get(tx.categoryName) ?? 0) + amt);
      totalSpend += amt;
    }
    const rows = Array.from(totals.entries())
      .map(([name, value], idx) => ({
        name,
        value: Math.round(value * 100) / 100,
        color: categoryColorMap.get(name) ?? PALETTE[idx % PALETTE.length],
        pct: totalSpend > 0 ? (value / totalSpend) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value)
      .map((row, idx) => ({...row, key: `cat_${idx}`}));
    return {rows, totalSpend};
  }, [filteredTx, convertToBase, currency, categoryColorMap]);

  // 3. Top Merchants + concentration headline
  const topMerchants = useMemo(() => {
    const map = new Map<string, {amount: number; count: number}>();
    let totalSpend = 0;
    for (const tx of filteredTx) {
      if (tx.type !== 'expense') continue;
      const amt = convertToBase(tx.amount, tx.currency ?? currency);
      const cur = map.get(tx.merchant) ?? {amount: 0, count: 0};
      cur.amount += amt;
      cur.count += 1;
      map.set(tx.merchant, cur);
      totalSpend += amt;
    }
    const sorted = Array.from(map.entries())
      .map(([merchant, stats]) => ({
        merchant,
        amount: Math.round(stats.amount * 100) / 100,
        count: stats.count,
        share: totalSpend > 0 ? (stats.amount / totalSpend) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
    const top3Share = sorted.slice(0, 3).reduce((s, r) => s + r.share, 0);
    return {rows: sorted, top3Share};
  }, [filteredTx, convertToBase, currency]);

  // 4, 5, 6. Period series (daily buckets for 1W/short custom, monthly otherwise): Income vs Expenses, Net Cash Flow, Savings Rate
  const monthlySeries = useMemo(() => {
    if (useDailyBuckets) {
      const days = enumerateDaysISO(rangeStartISO, rangeEndISO);
      return days.map((dayISO) => {
        let income = 0;
        let expenses = 0;
        for (const tx of filteredTx) {
          if (tx.date !== dayISO) continue;
          const amt = convertToBase(tx.amount, tx.currency ?? currency);
          if (tx.type === 'income') income += amt;
          else if (tx.type === 'expense') expenses += amt;
        }
        const net = income - expenses;
        const savingsRate = income > 0 ? Math.max(-100, Math.min(100, (net / income) * 100)) : 0;
        return {
          month: formatShortDate(dayISO),
          income: Math.round(income * 100) / 100,
          expenses: Math.round(expenses * 100) / 100,
          net: Math.round(net * 100) / 100,
          savingsRate: Math.round(savingsRate * 10) / 10,
        };
      });
    }

    return monthKeys.map((mk) => {
      let income = 0;
      let expenses = 0;
      for (const tx of filteredTx) {
        if (tx.monthKey !== mk) continue;
        const amt = convertToBase(tx.amount, tx.currency ?? currency);
        if (tx.type === 'income') income += amt;
        else if (tx.type === 'expense') expenses += amt;
      }
      const net = income - expenses;
      const savingsRate = income > 0 ? Math.max(-100, Math.min(100, (net / income) * 100)) : 0;
      return {
        month: formatMonthLabel(mk, true),
        income: Math.round(income * 100) / 100,
        expenses: Math.round(expenses * 100) / 100,
        net: Math.round(net * 100) / 100,
        savingsRate: Math.round(savingsRate * 10) / 10,
      };
    });
  }, [useDailyBuckets, rangeStartISO, rangeEndISO, monthKeys, filteredTx, convertToBase, currency]);

  // 7. Upcoming Recurring (Next 30 days)
  const upcomingRecurring = useMemo(() => {
    const today = getTodayISO();
    const limitDate = new Date();
    limitDate.setDate(limitDate.getDate() + 30);
    const limitISO = `${limitDate.getFullYear()}-${String(limitDate.getMonth() + 1).padStart(2, '0')}-${String(limitDate.getDate()).padStart(2, '0')}`;

    const items = recurringItems
      .filter((r) => {
        if (r.status !== 'active') return false;
        if (scopeFilter === 'mine' && r.scope === 'together') return false;
        if (scopeFilter === 'together' && r.scope !== 'together') return false;
        return r.nextDueDate <= limitISO;
      })
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));

    const totalBills = items
      .filter((r) => r.type === 'expense')
      .reduce((s, r) => s + convertToBase(r.amount, r.currency), 0);

    return {items, totalBills, today};
  }, [recurringItems, scopeFilter, convertToBase]);

  // 8. Tag Leaderboard
  const tagLeaderboard = useMemo(() => {
    const map = new Map<string, {amount: number; count: number}>();
    for (const tx of filteredTx) {
      if (!tx.tags || tx.tags.length === 0) continue;
      const amt = convertToBase(tx.amount, tx.currency ?? currency);
      for (const tag of tx.tags) {
        const cur = map.get(tag) ?? {amount: 0, count: 0};
        cur.amount += amt;
        cur.count += 1;
        map.set(tag, cur);
      }
    }
    return Array.from(map.entries())
      .map(([tag, stats]) => ({tag, ...stats}))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }, [filteredTx, convertToBase, currency]);

  const isDark = theme === 'dark';

  const spendingConfig = useMemo<ChartConfig>(
    () => ({
      total: {
        label: 'Total Spent',
        colors: {light: ['#C84050'], dark: ['#F87D8A']},
      },
    }),
    [],
  );

  const spendingChartOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 6, right: 10, top: 8, bottom: 4, containLabel: true},
      tooltip: buildAxisTooltipOption({
        isDark,
        colorMap: {total: isDark ? '#F87D8A' : '#C84050'},
        formatValue: (val) => formatCurrency(val, currency, {masked: privacyMode}),
      }),
    }),
    [isDark, currency, privacyMode],
  );

  const categoryConfig = useMemo<ChartConfig>(() => {
    const cfg: ChartConfig = {};
    for (const row of categoryBreakdown.rows) {
      cfg[row.key] = {
        label: row.name,
        colors: {light: [row.color], dark: [row.color]},
      };
    }
    return cfg;
  }, [categoryBreakdown.rows]);

  const categoryPieOptions = useMemo(() => {
    const colorMap: Record<string, string> = {};
    const labelMap: Record<string, string> = {};
    for (const row of categoryBreakdown.rows) {
      colorMap[row.key] = row.color;
      labelMap[row.key] = row.name;
    }
    return {
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      tooltip: buildPieTooltipOption({
        colorMap,
        labelMap,
        formatValue: (val) => formatCurrency(val, currency, {masked: privacyMode}),
      }),
    };
  }, [categoryBreakdown.rows, currency, privacyMode]);

  const incomeExpenseConfig = useMemo<ChartConfig>(
    () => ({
      income: {label: 'Income', colors: {light: ['#1F7A5A'], dark: ['#4ADEA8']}},
      expenses: {label: 'Expenses', colors: {light: ['#C84050'], dark: ['#F87D8A']}},
    }),
    [],
  );

  const incomeExpenseOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 6, right: 10, top: 8, bottom: 4, containLabel: true},
      tooltip: buildAxisTooltipOption({
        isDark,
        showCursor: false,
        colorMap: {
          income: isDark ? '#4ADEA8' : '#1F7A5A',
          expenses: isDark ? '#F87D8A' : '#C84050',
        },
        formatValue: (val) => formatCurrency(val, currency, {masked: privacyMode}),
      }),
    }),
    [isDark, currency, privacyMode],
  );

  const netCashflowData = useMemo(
    () => monthlySeries.map((m) => ({...m, zero: 0})),
    [monthlySeries],
  );

  const netCashflowConfig = useMemo<ChartConfig>(
    () => ({
      zero: {label: 'Zero', colors: {light: ['#9AA8B6'], dark: ['#52506A']}},
      net: {label: 'Net Cash Flow', colors: {light: ['#1F7A5A'], dark: ['#4ADEA8']}},
    }),
    [],
  );

  const netCashflowOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 6, right: 10, top: 8, bottom: 4, containLabel: true},
      tooltip: buildAxisTooltipOption({
        isDark,
        ignoreSeriesKeys: ['zero'],
        colorMap: {net: isDark ? '#4ADEA8' : '#1F7A5A'},
        formatValue: (val) => formatCurrency(val, currency, {masked: privacyMode}),
      }),
    }),
    [isDark, currency, privacyMode],
  );

  const savingsRateData = useMemo(
    () => monthlySeries.map((m) => ({...m, benchmark: 20})),
    [monthlySeries],
  );

  const savingsRateBarsData = useMemo(
    () =>
      monthlySeries.map((entry) => ({
        value: entry.savingsRate,
        itemStyle: {
          color:
            entry.savingsRate >= 20
              ? isDark
                ? '#4ADEA8'
                : '#1F7A5A'
              : entry.savingsRate >= 0
                ? isDark
                  ? '#F0B95B'
                  : '#B87318'
                : isDark
                  ? '#F87D8A'
                  : '#C84050',
          borderRadius: entry.savingsRate >= 0 ? [6, 6, 0, 0] : [0, 0, 6, 6],
        },
      })),
    [monthlySeries, isDark],
  );

  const savingsRateConfig = useMemo<ChartConfig>(
    () => ({
      savingsRate: {
        label: 'Savings Rate',
        colors: {light: ['#1F7A5A'], dark: ['#4ADEA8']},
      },
      benchmark: {
        label: '20% Benchmark',
        colors: {light: ['#1F7A5A'], dark: ['#4ADEA8']},
      },
    }),
    [],
  );

  const hasNegativeSavingsRate = useMemo(
    () => monthlySeries.some((m) => m.savingsRate < 0),
    [monthlySeries],
  );

  const savingsRateOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 6, right: 10, top: 8, bottom: 4, containLabel: true},
      yAxis: buildYAxisOption({
        isDark,
        min: hasNegativeSavingsRate ? undefined : 0,
        tickFormatter: (v) => (privacyMode ? '••%' : `${v}%`),
      }),
      tooltip: buildAxisTooltipOption({
        isDark,
        showCursor: false,
        ignoreSeriesKeys: ['benchmark'],
        formatValue: (val) => (privacyMode ? '••••' : `${val.toFixed(1)}%`),
      }),
    }),
    [isDark, privacyMode, hasNegativeSavingsRate],
  );

  return (
    <div className="space-y-6">
      {/* Header + Global Controls (filters stacked cleanly left-aligned under title/subtitle) */}
      <div className="space-y-3">
        <div>
          <h1 className="hidden lg:block font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
            Insights
          </h1>
          <p className="lg:mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            How fast you spend, top shops, monthly cashflow, and savings rate
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          <div className="grid grid-cols-6 sm:inline-flex rounded-2xl surface-card p-1">
            {PERIOD_OPTIONS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  if (period !== p.key) triggerHaptic('selection');
                  setPeriod(p.key);
                }}
                className={`relative min-h-[38px] rounded-xl px-2.5 sm:px-3 tabular-nums text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                  period === p.key
                    ? 'bg-primary text-primary-foreground'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white'
                }`}
              >
                <span className="relative z-10">{p.label}</span>
              </button>
            ))}
          </div>

          {period === 'CUSTOM' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-[156px]">
                <DatePicker value={customStart} onChange={setCustomStart} />
              </div>
              <span className="text-xs text-[#738291] dark:text-[#6E7E8F]">to</span>
              <div className="w-[156px]">
                <DatePicker value={customEnd} onChange={setCustomEnd} />
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
            {togetherSpace && (
              <SelectDropdown
                variant="toolbar"
                ariaLabel="Filter insights by workspace scope"
                value={scopeFilter}
                onChange={(val) => setScopeFilter(val as ScopeFilter)}
                active={scopeFilter !== 'all'}
                menuMinWidth={175}
                options={[
                  {value: 'all', label: 'Combined'},
                  {value: 'mine', label: 'Mine'},
                  {value: 'together', label: togetherSpace.name},
                ]}
                className="min-h-[44px] w-full sm:w-auto rounded-2xl text-xs"
              />
            )}

            {spaceMembers.length > 1 && (
              <SelectDropdown
                variant="toolbar"
                ariaLabel="Filter insights by member"
                value={memberFilter}
                onChange={setMemberFilter}
                active={memberFilter !== 'all'}
                menuMinWidth={195}
                options={[
                  {value: 'all', label: 'All Members'},
                  ...spaceMembers.map((m) => ({
                    value: m.uid,
                    label: m.isMe ? `${m.name} (You)` : m.name,
                  })),
                ]}
                className="min-h-[44px] w-full sm:w-auto rounded-2xl text-xs"
              />
            )}

            <SelectDropdown
              variant="toolbar"
              ariaLabel="Filter insights by account"
              value={accountFilter}
              onChange={setAccountFilter}
              active={accountFilter !== 'all'}
              align="right"
              menuMinWidth={230}
              searchPlaceholder="Search accounts…"
              groups={buildAccountSelectGroups({
                accounts,
                includeSharedGrouping: false,
                includeCreditCards: false,
                emptyOptionLabel: 'All Accounts',
                emptyOptionValue: 'all',
              })}
              className={`min-h-[44px] w-full sm:w-auto rounded-2xl text-xs ${
                !togetherSpace && spaceMembers.length <= 1 ? 'col-span-2 sm:col-span-1' : ''
              }`}
            />
          </div>
        </div>
      </div>

      {/* Mobile sticky section switcher (keeps charts scannable without endless scrolling) */}
      <div className="lg:hidden sticky top-[52px] z-20 -mx-4 px-4 py-2 bg-[#F7F7FA]/86 dark:bg-[#0C0B12]/86 backdrop-blur-lg">
        <div className="grid grid-cols-3 rounded-2xl surface-card p-1">
          {(
            [
              {id: 'spending', label: 'Spending'},
              {id: 'cashflow', label: 'Cashflow'},
              {id: 'upcoming', label: 'Bills & Tags'},
            ] as const
          ).map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => {
                if (mobileSection !== sec.id) triggerHaptic('selection');
                setMobileSection(sec.id);
              }}
              className={`relative min-h-[38px] rounded-xl px-2 text-xs font-medium transition-colors duration-150 ${
                mobileSection === sec.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              <span className="relative z-10">{sec.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Cashback Earned Summary Strip (shown whenever rebates exist in selected period) */}
      {periodCashback.total > 0 && (
        <div className="surface-card rounded-2xl sm:rounded-3xl px-4 py-3 flex items-center justify-between gap-3 border border-[#1F7A5A]/15 dark:border-[#4ADEA8]/15 bg-[#F4FBF8] dark:bg-[#10221C]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="icon-squircle flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E3F5ED] dark:bg-[#16382B] text-[#1F7A5A] dark:text-[#4ADEA8]">
              <Gift className="h-4 w-4" weight="duotone" />
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Cashback earned · {periodLabel}
              </p>
              <p className="text-[11px] text-[#4E5D6C] dark:text-[#8FB9A8]">
                {periodCashback.count} {periodCashback.count === 1 ? 'rebate' : 'rebates'} credited back from expenses
              </p>
            </div>
          </div>
          <span className="shrink-0 text-sm sm:text-lg font-bold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
            {formatCurrency(periodCashback.total, currency, {signed: true, masked: privacyMode})}
          </span>
        </div>
      )}

      {/* 8-Chart Responsive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* 1. Spending Over Time (Cumulative) */}
        <section
          className={`${mobileSection === 'spending' ? 'block' : 'hidden lg:block'} surface-card rounded-[28px] p-4 sm:p-6`}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Spending Over Time
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Total spending over {periodLabel}</p>
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
              {formatCurrency(categoryBreakdown.totalSpend, currency, {masked: privacyMode})}
            </span>
          </div>

          <div className="h-52 sm:h-56">
            {cumulativeSpendingData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#738291] dark:text-[#6E7E8F]">
                No expenses recorded in this period
              </div>
            ) : (
              <EChartsLineChart
                data={cumulativeSpendingData}
                config={spendingConfig}
                xDataKey="date"
                curveType="monotone"
                className="h-full w-full"
                chartOptions={spendingChartOptions}
              >
                <EChartsLineChart.Grid />
                <EChartsLineChart.XAxis dataKey="date" hideDots />
                <EChartsLineChart.YAxis
                  hideDots
                  tickFormatter={(v) =>
                    formatCurrency(Number(v ?? 0), currency, {
                      compact: true,
                      masked: privacyMode,
                    })
                  }
                />
                <EChartsLineChart.Tooltip variant="frosted-glass" roundness="xl" />
                <EChartsLineChart.Line dataKey="total" strokeWidth={2.5}>
                  {cumulativeSpendingData.length <= 1 ? (
                    <EChartsLineChart.Dot variant="colored-border" />
                  ) : null}
                  <EChartsLineChart.ActiveDot variant="border" />
                </EChartsLineChart.Line>
              </EChartsLineChart>
            )}
          </div>
        </section>

        {/* 2. Category Breakdown Donut */}
        <section
          className={`${mobileSection === 'spending' ? 'block' : 'hidden lg:block'} surface-card rounded-[28px] p-4 sm:p-6`}
        >
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Category Breakdown
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                Tap a category or slice to inspect · {periodLabel}
              </p>
            </div>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="min-h-[30px] rounded-xl bg-[#F1F0F6] dark:bg-[#1C192B] px-2.5 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]"
              >
                Reset
              </button>
            )}
          </div>

          {categoryBreakdown.rows.length === 0 ? (
            <div className="flex h-56 items-center justify-center text-xs text-[#738291] dark:text-[#6E7E8F]">
              No category spend in this period
            </div>
          ) : (() => {
            const activeSlice = selectedCategory
              ? categoryBreakdown.rows.find((r) => r.name === selectedCategory) ?? null
              : null;
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="relative h-52">
                  <EChartsPieChart
                    data={categoryBreakdown.rows}
                    config={categoryConfig}
                    dataKey="value"
                    nameKey="key"
                    selectedSector={activeSlice?.key ?? null}
                    onSelectionChange={(sel) => {
                      if (!sel) {
                        setSelectedCategory(null);
                        return;
                      }
                      const matched = categoryBreakdown.rows.find((r) => r.key === sel.dataKey);
                      setSelectedCategory(matched ? matched.name : null);
                    }}
                    className="h-full w-full"
                    chartOptions={categoryPieOptions}
                  >
                    <EChartsPieChart.Pie
                      innerRadius="60%"
                      outerRadius="88%"
                      cornerRadius={5}
                      paddingAngle={3}
                      isClickable
                    />
                    <EChartsPieChart.Tooltip variant="frosted-glass" roundness="xl" />
                  </EChartsPieChart>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                    <span className="max-w-[96px] truncate text-[10px] uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                      {activeSlice ? activeSlice.name : 'Total'}
                    </span>
                    <span className="text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                      {formatCurrency(
                        activeSlice ? activeSlice.value : categoryBreakdown.totalSpend,
                        currency,
                        {compact: true, masked: privacyMode},
                      )}
                    </span>
                    {activeSlice && (
                      <span className="text-[10px] font-medium tabular-nums text-brand-ink">
                        {activeSlice.pct.toFixed(0)}%
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                  {categoryBreakdown.rows.map((row) => {
                    const isSelected = activeSlice?.name === row.name;
                    return (
                      <button
                        key={row.name}
                        type="button"
                        title={row.name}
                        onClick={() =>
                          setSelectedCategory((prev) => (prev === row.name ? null : row.name))
                        }
                        aria-pressed={isSelected}
                        className={`no-press flex w-full min-h-[38px] items-center justify-between gap-2 rounded-xl px-2.5 text-left text-xs transition ${
                          isSelected
                            ? 'bg-[#E6E6FA] dark:bg-[#21203B] text-brand-ink'
                            : 'hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{backgroundColor: row.color}}
                          />
                          <span
                            dir="auto"
                            className={`truncate ${
                              isSelected
                                ? 'font-semibold text-brand-ink'
                                : 'text-[#4E5D6C] dark:text-[#CBD5E1]'
                            }`}
                          >
                            {row.name}
                          </span>
                        </div>
                        <span className="shrink-0 tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
                          {row.pct.toFixed(0)}%
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </section>

        {/* 3. Top Merchants */}
        <section
          className={`${mobileSection === 'spending' ? 'block' : 'hidden lg:block'} surface-card rounded-[28px] p-4 sm:p-6`}
        >
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Top Merchants
            </h2>
            <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
              {topMerchants.rows.length === 1
                ? `Top merchant makes up ${topMerchants.top3Share.toFixed(0)}% of your spending`
                : topMerchants.rows.length > 1
                  ? `Top ${Math.min(3, topMerchants.rows.length)} merchants make up ${topMerchants.top3Share.toFixed(0)}% of your spending`
                  : 'Highest spend destinations'}
            </p>
          </div>

          {topMerchants.rows.length === 0 ? (
            <div className="flex h-52 items-center justify-center text-xs text-[#738291] dark:text-[#6E7E8F]">
              No merchants recorded yet
            </div>
          ) : (
            <div className="space-y-3">
              {topMerchants.rows.map((m) => {
                const maxVal = topMerchants.rows[0].amount || 1;
                const widthPct = Math.max(4, (m.amount / maxVal) * 100);
                return (
                  <div key={m.merchant} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1 min-w-0">
                        <span
                          dir="auto"
                          title={m.merchant}
                          className="truncate font-medium text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {m.merchant}
                        </span>
                        <span className="shrink-0 font-normal text-[#738291] dark:text-[#6E7E8F]">
                          · {m.count}×
                        </span>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                        {formatCurrency(m.amount, currency, {masked: privacyMode})}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F1F0F6] dark:bg-[#1C192B] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-track"
                        style={{width: `${widthPct}%`}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. Income vs Expenses */}
        <section
          className={`${mobileSection === 'cashflow' ? 'block' : 'hidden lg:block'} surface-card rounded-[28px] p-4 sm:p-6`}
        >
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Income vs Expenses
            </h2>
            <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Monthly inflow vs outflow comparison</p>
          </div>

          <div className="h-52 sm:h-56">
            <EChartsBarChart
              data={monthlySeries}
              config={incomeExpenseConfig}
              xDataKey="month"
              barRadius={6}
              barGap={4}
              className="h-full w-full"
              chartOptions={incomeExpenseOptions}
            >
              <EChartsBarChart.Grid />
              <EChartsBarChart.XAxis dataKey="month" hideDots />
              <EChartsBarChart.YAxis
                hideDots
                tickFormatter={(v) =>
                  formatCurrency(Number(v ?? 0), currency, {
                    compact: true,
                    masked: privacyMode,
                  })
                }
              />
              <EChartsBarChart.Tooltip variant="frosted-glass" roundness="xl" />
              <EChartsBarChart.Bar dataKey="income" radius={6} enableHoverHighlight />
              <EChartsBarChart.Bar dataKey="expenses" radius={6} enableHoverHighlight />
            </EChartsBarChart>
          </div>
        </section>

        {/* 5. Net Cash Flow */}
        <section
          className={`${mobileSection === 'cashflow' ? 'block' : 'hidden lg:block'} surface-card rounded-[28px] p-4 sm:p-6`}
        >
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Net Cash Flow
            </h2>
            <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Monthly surplus or deficit</p>
          </div>

          <div className="h-52 sm:h-56">
            <EChartsAreaChart
              data={netCashflowData}
              config={netCashflowConfig}
              xDataKey="month"
              curveType="monotone"
              className="h-full w-full"
              chartOptions={netCashflowOptions}
            >
              <EChartsAreaChart.Grid />
              <EChartsAreaChart.XAxis dataKey="month" hideDots />
              <EChartsAreaChart.YAxis
                hideDots
                tickFormatter={(v) =>
                  formatCurrency(Number(v ?? 0), currency, {
                    compact: true,
                    masked: privacyMode,
                  })
                }
              />
              <EChartsAreaChart.Tooltip variant="frosted-glass" roundness="xl" />
              <EChartsAreaChart.Area
                dataKey="zero"
                variant="none"
                strokeVariant="dashed"
                strokeWidth={1}
              />
              <EChartsAreaChart.Area dataKey="net" variant="gradient" strokeVariant="solid" strokeWidth={2.5}>
                <EChartsAreaChart.ActiveDot variant="border" />
              </EChartsAreaChart.Area>
            </EChartsAreaChart>
          </div>
        </section>

        {/* 6. Savings Rate */}
        <section
          className={`${mobileSection === 'cashflow' ? 'block' : 'hidden lg:block'} surface-card rounded-[28px] p-4 sm:p-6`}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Savings Rate
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Percentage of income saved · 20% benchmark</p>
            </div>
          </div>

          <div className="h-52 sm:h-56">
            <EChartsComposedChart
              data={savingsRateData}
              config={savingsRateConfig}
              xDataKey="month"
              className="h-full w-full"
              chartOptions={savingsRateOptions}
            >
              <EChartsComposedChart.Grid />
              <EChartsComposedChart.XAxis dataKey="month" hideDots />
              <EChartsComposedChart.YAxis
                hideDots
                tickFormatter={(v) => (privacyMode ? '••%' : `${Number(v ?? 0)}%`)}
              />
              <EChartsComposedChart.Tooltip variant="frosted-glass" roundness="xl" />
              <EChartsComposedChart.Bar
                dataKey="savingsRate"
                radius={6}
                barProps={{
                  barMaxWidth: 34,
                  data: savingsRateBarsData,
                }}
              />
              <EChartsComposedChart.Line
                dataKey="benchmark"
                strokeVariant="dashed"
                lineProps={{
                  silent: true,
                  symbol: 'none',
                  lineStyle: {
                    width: 1.5,
                    type: 'dashed',
                    color: isDark ? '#4ADEA8' : '#1F7A5A',
                  },
                  emphasis: {disabled: true},
                }}
              />
            </EChartsComposedChart>
          </div>
        </section>

        {/* 7. Upcoming Recurring (30d) */}
        <section
          className={`${mobileSection === 'upcoming' ? 'block' : 'hidden lg:block'} surface-card rounded-[28px] p-4 sm:p-6`}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Upcoming Recurring (30d)
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Scheduled bills & paychecks due soon</p>
            </div>
            <span className="shrink-0 text-xs font-semibold tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
              Bills {formatCurrency(upcomingRecurring.totalBills, currency, {masked: privacyMode})}
            </span>
          </div>

          {upcomingRecurring.items.length === 0 ? (
            <div className="flex h-44 items-center justify-center text-xs text-[#738291] dark:text-[#6E7E8F]">
              No recurring items due in the next 30 days
            </div>
          ) : (
            <div className="divide-y divide-[#111820]/[0.06] dark:divide-white/[0.06]">
              {upcomingRecurring.items.slice(0, 6).map((item) => {
                const overdue = item.nextDueDate < upcomingRecurring.today;
                return (
                  <div
                    key={`${item.scope ?? 'mine'}_${item.id}`}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p
                        dir="auto"
                        title={item.title}
                        className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]"
                      >
                        {item.title}
                      </p>
                      <p
                        title={`${overdue ? 'Overdue · ' : ''}${formatShortDate(item.nextDueDate)} · ${item.categoryName}`}
                        className="truncate text-xs text-[#738291] dark:text-[#6E7E8F]"
                      >
                        {overdue ? 'Overdue · ' : ''}
                        {formatShortDate(item.nextDueDate)} · {item.categoryName}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-semibold tabular-nums ${
                        item.type === 'income'
                          ? 'text-[#1F7A5A] dark:text-[#4ADEA8]'
                          : 'text-[#111820] dark:text-[#F1F5F9]'
                      }`}
                    >
                      {item.type === 'income' ? '+' : '-'}
                      {formatCurrency(item.amount, item.currency, {masked: privacyMode})}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 8. Tag Leaderboard */}
        <section
          className={`${mobileSection === 'upcoming' ? 'block' : 'hidden lg:block'} surface-card rounded-[28px] p-4 sm:p-6`}
        >
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Tag Leaderboard
            </h2>
            <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Top #tags across transactions · {periodLabel}</p>
          </div>

          {tagLeaderboard.length === 0 ? (
            <div className="flex h-44 items-center justify-center text-xs text-[#738291] dark:text-[#6E7E8F]">
              Add #tags in Quick Entry or transactions to track trips & projects
            </div>
          ) : (
            <div className="space-y-3">
              {tagLeaderboard.map((row) => {
                const maxVal = tagLeaderboard[0].amount || 1;
                const widthPct = Math.max(6, (row.amount / maxVal) * 100);
                return (
                  <div key={row.tag} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1 min-w-0">
                        <span
                          dir="auto"
                          title={`#${row.tag}`}
                          className="truncate tabular-nums font-medium text-brand-ink"
                        >
                          #{row.tag}
                        </span>
                        <span className="shrink-0 font-sans text-[#738291] dark:text-[#6E7E8F]">
                          · {row.count} {row.count === 1 ? 'entry' : 'entries'}
                        </span>
                      </div>
                      <span className="shrink-0 font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                        {formatCurrency(row.amount, currency, {masked: privacyMode})}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F1F0F6] dark:bg-[#1C192B] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-track"
                        style={{width: `${widthPct}%`}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
