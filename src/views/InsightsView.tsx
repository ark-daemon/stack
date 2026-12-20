import React, {useMemo, useRef, useState} from 'react';
import * as echarts from 'echarts/core';
import {MarkLineComponent, VisualMapComponent} from 'echarts/components';
import {
  EChartsAreaChart,
  type ChartConfig,
} from '@/components/evilcharts/charts/echarts-area-chart';
import {EChartsBarChart} from '@/components/evilcharts/charts/echarts-bar-chart';
import {EChartsComposedChart} from '@/components/evilcharts/charts/echarts-composed-chart';
import {EChartsPieChart} from '@/components/evilcharts/charts/echarts-pie-chart';
import {Gift, Hash, Target, TrendingUp, X} from '../components/icons';
import {CategoryIcon} from '../components/CategoryIcon';
import {MoneyText} from '../components/MoneyText';

echarts.use([VisualMapComponent, MarkLineComponent]);
import {SelectDropdown} from '../components/SelectDropdown';
import {SpaceDropdown} from '../components/SpaceDropdown';
import {useFinance} from '../context/FinanceContext';
import {computeCashbackSummary, isExcludedFromCashflow} from '../lib/financeMetrics';
import {resolveTransactionBaseAmount} from '../lib/ledgerEngine';
import {
  buildAxisTooltipOption,
  buildPieTooltipOption,
  buildYAxisOption,
  CHART_FONT_FAMILY,
  shouldAnimateChart,
} from '../lib/chartHelpers';
import {getCashflowHex, useCashflowPalette} from '../lib/cashflowPalette';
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

function enumerateDaysISO(startISO: string, endISO: string, maxDays = 400): string[] {
  const out: string[] = [];
  let cur = startISO;
  for (let i = 0; i < maxDays && cur <= endISO; i++) {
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

const PALETTE = [
  '#7A73C4',
  '#2E7FB5',
  '#D48024',
  '#288B90',
  '#C84B59',
  '#9E56AC',
  '#4F8F5B',
  '#5C6B7A',
  '#6366F1',
  '#B85D8E',
  '#3B82A6',
  '#8C6B4F',
];

export const InsightsView: React.FC = () => {
  const {
    transactions,
    categories,
    categoryGroups,
    accounts,
    currency,
    dateFormat,
    theme,
    privacyMode,
    spaceMembers,
    fxRates,
    convertToBase,
  } = useFinance();

  const [period, setPeriod] = useState<PeriodWindow>('3M');
  const todayISO = getTodayISO();
  const [customStart, setCustomStart] = useState<string>(() => shiftDaysISO(todayISO, -29));
  const [customEnd, setCustomEnd] = useState<string>(() => todayISO);
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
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
        periodLabel: `${formatShortDate(start, dateFormat)} – ${formatShortDate(end, dateFormat)}`,
      };
    }
    const count = PERIOD_MONTHS[period];
    const list: string[] = [];
    for (let i = count - 1; i >= 0; i--) {
      list.push(shiftMonthKey(currentMonth, -i));
    }
    return {
      rangeStartISO: `${list[0]}-01`,
      rangeEndISO: `${currentMonth}-31`,
      monthKeys: list,
      useDailyBuckets: false,
      periodLabel: period,
    };
  }, [period, todayISO, customStart, customEnd, currentMonth, dateFormat]);

  // All tags available in the workspace for the #Tags filter dropdown
  const tagDropdownOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tx of transactions) {
      for (const raw of tx.tags ?? []) {
        const clean = raw.replace(/^#/, '').trim().toLowerCase();
        if (!clean) continue;
        counts.set(clean, (counts.get(clean) ?? 0) + 1);
      }
    }
    const sorted = Array.from(counts.entries()).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
    );
    return [
      {value: 'all', label: 'All Tags'},
      ...sorted.map(([tag, count]) => ({
        value: tag,
        label: `#${tag}`,
        meta: `${count}`,
      })),
    ];
  }, [transactions]);

  // Base transactions in range + space/member/wallet/tag filters
  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (isExcludedFromCashflow(t)) return false;
      if (t.date < rangeStartISO || t.date > rangeEndISO) return false;
      if (scopeFilter === 'mine' && t.scope === 'together') return false;
      if (scopeFilter === 'together' && t.scope !== 'together') return false;
      if (memberFilter !== 'all' && t.ownerId !== memberFilter) return false;
      if (accountFilter !== 'all' && t.accountId !== accountFilter) return false;
      if (tagFilter !== 'all') {
        const txTags = (t.tags ?? []).map((raw) => raw.replace(/^#/, '').trim().toLowerCase());
        if (!txTags.includes(tagFilter)) return false;
      }
      return true;
    });
  }, [
    transactions,
    rangeStartISO,
    rangeEndISO,
    scopeFilter,
    memberFilter,
    accountFilter,
    tagFilter,
  ]);

  // Transactions scoped by optional interactive category slice click
  const categoryScopedTx = useMemo(() => {
    if (!selectedCategory) return filteredTx;
    return filteredTx.filter((t) => t.categoryName === selectedCategory);
  }, [filteredTx, selectedCategory]);

  const categoryById = useMemo(() => {
    const map = new Map<string, (typeof categories)[number]>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => {
      const hex = CATEGORY_COLOR_META[c.color]?.hex;
      if (hex) map.set(c.name, hex);
    });
    return map;
  }, [categories]);

  const periodCashback = useMemo(
    () => computeCashbackSummary(filteredTx, convertToBase, currency),
    [filteredTx, convertToBase, currency]
  );

  // 1. Spending Over Time (True proportional daily calendar scale across active range)
  const {cumulativeSpendingData, activeSpendingDays} = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const tx of categoryScopedTx) {
      if (tx.type !== 'expense') continue;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      byDate.set(tx.date, (byDate.get(tx.date) ?? 0) + amt);
    }
    const sortedDates = Array.from(byDate.keys()).sort();
    if (sortedDates.length === 0) {
      return {cumulativeSpendingData: [], activeSpendingDays: 0};
    }
    if (sortedDates.length === 1) {
      const onlyDate = sortedDates[0];
      const total = Math.round((byDate.get(onlyDate) ?? 0) * 100) / 100;
      return {
        activeSpendingDays: 1,
        cumulativeSpendingData: [
          {iso: onlyDate, date: formatShortDate(onlyDate, dateFormat), dayTotal: total, total},
        ],
      };
    }
    const startISO = sortedDates[0];
    const lastTxISO = sortedDates[sortedDates.length - 1];
    const endISO = lastTxISO;
    const allDays = enumerateDaysISO(startISO, endISO, 400);
    let running = 0;
    const series = allDays.map((d) => {
      const dayTotal = byDate.get(d) ?? 0;
      running += dayTotal;
      return {
        iso: d,
        date: formatShortDate(d, dateFormat),
        dayTotal: Math.round(dayTotal * 100) / 100,
        total: Math.round(running * 100) / 100,
      };
    });
    return {cumulativeSpendingData: series, activeSpendingDays: sortedDates.length};
  }, [categoryScopedTx, fxRates, currency, dateFormat]);

  const scopedTotalSpend = useMemo(
    () =>
      cumulativeSpendingData.length > 0
        ? cumulativeSpendingData[cumulativeSpendingData.length - 1].total
        : 0,
    [cumulativeSpendingData]
  );

  // 2. Category Breakdown Donut (deduplicated slice colors so distinct categories never share hues)
  const categoryBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    let totalSpend = 0;
    for (const tx of filteredTx) {
      if (tx.type !== 'expense') continue;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      totals.set(tx.categoryName, (totals.get(tx.categoryName) ?? 0) + amt);
      totalSpend += amt;
    }
    const sorted = Array.from(totals.entries())
      .map(([name, value]) => ({
        name,
        value: Math.round(value * 100) / 100,
        pct: totalSpend > 0 ? (value / totalSpend) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);

    const usedColors = new Set<string>();
    const warmOrangeFamily = new Set(['#c48228', '#d48024', '#d97706', '#e07a3d', '#c96f3a', '#d87a4a', '#b87424']);
    let usedWarmOrange = false;
    let paletteCursor = 0;

    const pickDistinctColor = (preferred?: string): string => {
      const norm = preferred?.toLowerCase();
      if (norm && !usedColors.has(norm) && !(warmOrangeFamily.has(norm) && usedWarmOrange)) {
        usedColors.add(norm);
        if (warmOrangeFamily.has(norm)) usedWarmOrange = true;
        return preferred!;
      }
      for (let step = 0; step < PALETTE.length; step++) {
        const candidate = PALETTE[(paletteCursor + step) % PALETTE.length];
        const cNorm = candidate.toLowerCase();
        if (!usedColors.has(cNorm) && !(warmOrangeFamily.has(cNorm) && usedWarmOrange)) {
          paletteCursor = (paletteCursor + step + 1) % PALETTE.length;
          usedColors.add(cNorm);
          if (warmOrangeFamily.has(cNorm)) usedWarmOrange = true;
          return candidate;
        }
      }
      const fallback = PALETTE[paletteCursor % PALETTE.length];
      paletteCursor += 1;
      return fallback;
    };

    const rows = sorted.map((row, idx) => ({
      ...row,
      color: pickDistinctColor(categoryColorMap.get(row.name)),
      key: `cat_${idx}`,
    }));
    return {rows, totalSpend};
  }, [filteredTx, fxRates, currency, categoryColorMap]);

  // 3. Top Merchants (respects interactive Donut selection too!)
  const topMerchants = useMemo(() => {
    const map = new Map<string, {amount: number; count: number; categoryId: string}>();
    let totalSpend = 0;
    for (const tx of categoryScopedTx) {
      if (tx.type !== 'expense') continue;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      const cur = map.get(tx.merchant) ?? {amount: 0, count: 0, categoryId: tx.categoryId};
      cur.amount += amt;
      cur.count += 1;
      map.set(tx.merchant, cur);
      totalSpend += amt;
    }
    const sorted = Array.from(map.entries())
      .map(([merchant, stats]) => ({
        merchant,
        categoryId: stats.categoryId,
        amount: Math.round(stats.amount * 100) / 100,
        count: stats.count,
        share: totalSpend > 0 ? (stats.amount / totalSpend) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
    const top3Share = sorted.slice(0, 3).reduce((s, r) => s + r.share, 0);
    return {rows: sorted, top3Share};
  }, [categoryScopedTx, fxRates, currency]);

  // 4, 5, 6. Period series: Income vs Expenses, Net Cash Flow, Savings Rate (single O(N) Map pass)
  const monthlySeries = useMemo(() => {
    const totalsByBucket = new Map<string, {income: number; expenses: number}>();
    for (const tx of filteredTx) {
      const bucketKey = useDailyBuckets ? tx.date : tx.monthKey;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      const bucket = totalsByBucket.get(bucketKey) ?? {income: 0, expenses: 0};
      if (tx.type === 'income') bucket.income += amt;
      else if (tx.type === 'expense') bucket.expenses += amt;
      totalsByBucket.set(bucketKey, bucket);
    }

    if (useDailyBuckets) {
      const days = enumerateDaysISO(rangeStartISO, rangeEndISO);
      return days.map((dayISO) => {
        const bucket = totalsByBucket.get(dayISO);
        const income = bucket?.income ?? 0;
        const expenses = bucket?.expenses ?? 0;
        const net = income - expenses;
        const savingsRate =
          income > 0
            ? Math.max(-100, Math.min(100, (net / income) * 100))
            : expenses > 0
              ? -100
              : 0;
        return {
          month: formatShortDate(dayISO, dateFormat),
          income: Math.round(income * 100) / 100,
          expenses: Math.round(expenses * 100) / 100,
          net: Math.round(net * 100) / 100,
          savingsRate: Math.round(savingsRate * 10) / 10,
        };
      });
    }

    return monthKeys.map((mk) => {
      const bucket = totalsByBucket.get(mk);
      const income = bucket?.income ?? 0;
      const expenses = bucket?.expenses ?? 0;
      const net = income - expenses;
      const savingsRate =
        income > 0
          ? Math.max(-100, Math.min(100, (net / income) * 100))
          : expenses > 0
            ? -100
            : 0;
      return {
        month: formatMonthLabel(mk, true),
        income: Math.round(income * 100) / 100,
        expenses: Math.round(expenses * 100) / 100,
        net: Math.round(net * 100) / 100,
        savingsRate: Math.round(savingsRate * 10) / 10,
      };
    });
  }, [useDailyBuckets, rangeStartISO, rangeEndISO, monthKeys, filteredTx, fxRates, currency, dateFormat]);

  const periodNetSummary = useMemo(() => {
    let income = 0;
    let expenses = 0;
    for (const p of monthlySeries) {
      income += p.income;
      expenses += p.expenses;
    }
    const net = income - expenses;
    const rate = income > 0 ? (net / income) * 100 : 0;
    return {income, expenses, net, rate};
  }, [monthlySeries]);

  // 7. Budget Pace (NEW: Planned vs Actual horizontal bars by Parent Category with day-of-month pace marker)
  const budgetPace = useMemo(() => {
    const now = new Date();
    const day = now.getDate();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const pacePct = Math.min(96, Math.max(4, (day / daysInMonth) * 100));

    const monthSpentByCatId = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.monthKey !== currentMonth || tx.type !== 'expense' || isExcludedFromCashflow(tx)) {
        continue;
      }
      if (scopeFilter === 'mine' && tx.scope === 'together') continue;
      if (scopeFilter === 'together' && tx.scope !== 'together') continue;
      if (memberFilter !== 'all' && tx.ownerId !== memberFilter) continue;
      if (accountFilter !== 'all' && tx.accountId !== accountFilter) continue;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      monthSpentByCatId.set(tx.categoryId, (monthSpentByCatId.get(tx.categoryId) ?? 0) + amt);
    }

    const expenseGroups = [...categoryGroups]
      .filter((g) => g.groupType !== 'income')
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
    const groupById = new Map(expenseGroups.map((g) => [g.id, g]));

    const rowsMap = new Map<
      string,
      {
        id: string;
        name: string;
        icon: string;
        color: keyof typeof CATEGORY_COLOR_META;
        planned: number;
        actual: number;
      }
    >();

    for (const cat of categories) {
      if (cat.categoryType === 'income') continue;
      const spent = monthSpentByCatId.get(cat.id) ?? 0;
      const limit = cat.monthlyLimit || 0;
      if (limit <= 0 && spent <= 0) continue;

      const parent = cat.groupId ? groupById.get(cat.groupId) : undefined;
      const key = parent ? parent.id : `cat_${cat.id}`;
      const existing = rowsMap.get(key) ?? {
        id: key,
        name: parent ? parent.name : cat.name,
        icon: parent ? parent.icon : cat.icon,
        color: parent ? parent.color : cat.color,
        planned: 0,
        actual: 0,
      };
      existing.planned += limit;
      existing.actual += spent;
      rowsMap.set(key, existing);
    }

    const rows = Array.from(rowsMap.values())
      .filter((r) => r.planned > 0)
      .map((r) => ({
        ...r,
        pct: r.planned > 0 ? (r.actual / r.planned) * 100 : 0,
      }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 6);

    const totalPlanned = rows.reduce((s, r) => s + r.planned, 0);
    const totalActual = rows.reduce((s, r) => s + r.actual, 0);

    return {rows, day, daysInMonth, pacePct, totalPlanned, totalActual};
  }, [
    transactions,
    currentMonth,
    scopeFilter,
    memberFilter,
    accountFilter,
    categories,
    categoryGroups,
    fxRates,
    currency,
  ]);

  // 8. Tag Leaderboard (expenses only to match "Top #tags by spend")
  const tagLeaderboard = useMemo(() => {
    const map = new Map<string, {amount: number; count: number}>();
    for (const tx of categoryScopedTx) {
      if (tx.type !== 'expense' || !tx.tags || tx.tags.length === 0) continue;
      const amt = resolveTransactionBaseAmount(tx, currency, fxRates);
      for (const raw of tx.tags) {
        const tag = raw.replace(/^#/, '').trim().toLowerCase();
        if (!tag) continue;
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
  }, [categoryScopedTx, fxRates, currency]);

  const isDark = theme === 'dark';
  const [cashflowPalette] = useCashflowPalette();
  const cfLight = useMemo(() => getCashflowHex(false, cashflowPalette), [cashflowPalette]);
  const cfDark = useMemo(() => getCashflowHex(true, cashflowPalette), [cashflowPalette]);
  const cfActive = isDark ? cfDark : cfLight;

  const spendingConfig = useMemo<ChartConfig>(
    () => ({
      total: {
        label: 'Total Spent',
        colors: {light: [cfLight.neg], dark: [cfDark.neg]},
      },
    }),
    [cfLight.neg, cfDark.neg]
  );

  const privacyModeRef = useRef(privacyMode);
  privacyModeRef.current = privacyMode;

  const spendingChartOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 4, right: 22, top: 8, bottom: 4, containLabel: true},
      yAxis: buildYAxisOption({
        isDark,
        tickFormatter: (v) =>
          formatCurrency(Number(v ?? 0), currency, {
            compact: true,
            masked: privacyMode,
          }),
      }),
      tooltip: buildAxisTooltipOption({
        isDark,
        colorMap: {total: cfActive.neg},
        formatValue: (val) => formatCurrency(val, currency, {masked: privacyModeRef.current}),
      }),
    }),
    [isDark, currency, privacyMode, cfActive.neg]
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
        formatValue: (val) => formatCurrency(val, currency, {masked: privacyModeRef.current}),
      }),
    };
  }, [categoryBreakdown.rows, currency]);

  const incomeExpenseConfig = useMemo<ChartConfig>(
    () => ({
      income: {label: 'Income', colors: {light: [cfLight.pos], dark: [cfDark.pos]}},
      expenses: {label: 'Expenses', colors: {light: [cfLight.neg], dark: [cfDark.neg]}},
    }),
    [cfLight.pos, cfLight.neg, cfDark.pos, cfDark.neg]
  );

  const incomeExpenseOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 4, right: 22, top: 8, bottom: 4, containLabel: true},
      yAxis: buildYAxisOption({
        isDark,
        tickFormatter: (v) =>
          formatCurrency(Number(v ?? 0), currency, {
            compact: true,
            masked: privacyMode,
          }),
      }),
      tooltip: buildAxisTooltipOption({
        isDark,
        showCursor: false,
        colorMap: {
          income: cfActive.pos,
          expenses: cfActive.neg,
        },
        formatValue: (val) => formatCurrency(val, currency, {masked: privacyModeRef.current}),
      }),
    }),
    [isDark, currency, privacyMode, cfActive.pos, cfActive.neg]
  );

  const netCashflowData = useMemo(
    () => monthlySeries.map((m) => ({...m, zero: 0})),
    [monthlySeries]
  );

  const isPositiveNet = periodNetSummary.net >= 0;
  const netCashflowConfig = useMemo<ChartConfig>(
    () => ({
      zero: {label: 'Zero', colors: {light: ['#9AA8B6'], dark: ['#52506A']}},
      net: {
        label: 'Net Cash Flow',
        colors: {light: [cfLight.pos], dark: [cfDark.pos]},
      },
    }),
    [cfLight.pos, cfDark.pos]
  );

  const netCashflowOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 4, right: 22, top: 8, bottom: 4, containLabel: true},
      yAxis: buildYAxisOption({
        isDark,
        tickFormatter: (v) =>
          formatCurrency(Number(v ?? 0), currency, {
            compact: true,
            masked: privacyMode,
          }),
      }),
      visualMap: {
        show: false,
        type: 'piecewise' as const,
        dimension: 1,
        pieces: [
          {gt: 0.001, color: cfActive.pos},
          {gte: -0.001, lte: 0.001, color: isDark ? '#52506A' : '#9AA8B6'},
          {lt: -0.001, color: cfActive.neg},
        ],
      },
      tooltip: buildAxisTooltipOption({
        isDark,
        ignoreSeriesKeys: ['zero'],
        formatValue: (val) => formatCurrency(val, currency, {signed: true, masked: privacyModeRef.current}),
      }),
    }),
    [isDark, currency, privacyMode, cfActive.pos, cfActive.neg]
  );

  const savingsRateData = useMemo(
    () => monthlySeries.map((m) => ({...m, benchmark: 20})),
    [monthlySeries]
  );

  const savingsRateBarsData = useMemo(
    () =>
      monthlySeries.map((entry) => {
        const baseColor =
          entry.savingsRate >= 20
            ? cfActive.pos
            : entry.savingsRate >= 0
              ? cfActive.warn
              : cfActive.neg;
        return {
          value: entry.savingsRate,
          itemStyle: {
            color: {
              type: 'linear' as const,
              x: 0,
              y: entry.savingsRate >= 0 ? 0 : 1,
              x2: 0,
              y2: entry.savingsRate >= 0 ? 1 : 0,
              colorStops: [
                {offset: 0, color: baseColor},
                {offset: 1, color: `${baseColor}73`},
              ],
            },
            borderRadius: entry.savingsRate >= 0 ? [8, 8, 0, 0] : [0, 0, 8, 8],
          },
        };
      }),
    [monthlySeries, cfActive.pos, cfActive.warn, cfActive.neg]
  );

  const savingsRateConfig = useMemo<ChartConfig>(
    () => ({
      savingsRate: {
        label: 'Savings Rate',
        colors: {light: [cfLight.pos], dark: [cfDark.pos]},
      },
      benchmark: {
        label: '20% Target',
        colors: {light: [cfLight.pos], dark: [cfDark.pos]},
      },
    }),
    [cfLight.pos, cfDark.pos]
  );

  const minSavingsRate = useMemo(
    () => monthlySeries.reduce((min, m) => Math.min(min, m.savingsRate), 0),
    [monthlySeries]
  );

  const maxSavingsRate = useMemo(
    () => monthlySeries.reduce((max, m) => Math.max(max, m.savingsRate), 25),
    [monthlySeries]
  );

  const savingsRateOptions = useMemo(
    () => ({
      textStyle: {fontFamily: CHART_FONT_FAMILY},
      grid: {left: 4, right: 34, top: 8, bottom: 4, containLabel: true},
      yAxis: buildYAxisOption({
        isDark,
        min: minSavingsRate < 0 ? Math.max(-100, Math.floor(minSavingsRate / 20) * 20) : 0,
        max: Math.min(100, Math.max(25, Math.ceil(maxSavingsRate / 20) * 20)),
        tickFormatter: (v) => (privacyMode ? '••%' : `${v}%`),
      }),
      tooltip: buildAxisTooltipOption({
        isDark,
        showCursor: false,
        ignoreSeriesKeys: ['benchmark'],
        formatValue: (val) => (privacyMode ? '••••' : `${val.toFixed(1)}%`),
      }),
    }),
    [isDark, privacyMode, minSavingsRate, maxSavingsRate]
  );

  return (
    <div className="space-y-4">
      {/* Header + Left-Aligned Controls Directly Under Title & Subtitle */}
      <div className="space-y-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-[#111820] dark:text-[#F2F2F3]">
            Stats
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9A9AA3]">
            Trends, top categories, and monthly cashflow
          </p>
        </div>

        {/* Timeframe pills + single-row horizontally scrollable filter strip */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          <div className="grid grid-cols-[repeat(5,minmax(0,1fr))_auto] sm:inline-flex rounded-2xl surface-recessed filter-track-compact p-1 w-full sm:w-auto">
            {PERIOD_OPTIONS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  if (period !== p.key) triggerHaptic('selection');
                  setPeriod(p.key);
                }}
                className={`no-press min-h-[34px] rounded-xl px-2 sm:px-3 tabular-nums text-xs font-semibold whitespace-nowrap ${
                  period === p.key
                    ? 'seg-pill-active'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar flex-nowrap -mx-1 px-1 pb-0.5 sm:mx-0 sm:px-0 sm:pb-0">
            <SpaceDropdown
              mode="filter"
              value={scopeFilter}
              onChange={(next) => {
                setScopeFilter(next);
                if (next === 'mine') setMemberFilter('all');
              }}
              ariaLabel="Filter stats by space"
              className="min-h-[40px] shrink-0 rounded-xl text-xs"
            />

            <SelectDropdown
              variant="toolbar"
              ariaLabel="Filter stats by wallet"
              value={accountFilter}
              onChange={setAccountFilter}
              active={accountFilter !== 'all'}
              menuMinWidth={230}
              searchable
              searchPlaceholder="Search wallets…"
              groups={buildAccountSelectGroups({
                accounts,
                includeSharedGrouping: false,
                includeCreditCards: false,
                emptyOptionLabel: 'All Wallets',
                emptyOptionValue: 'all',
              })}
              className="min-h-[40px] shrink-0 rounded-xl text-xs"
            />

            <SelectDropdown
              variant="toolbar"
              ariaLabel="Filter stats by tag"
              value={tagFilter}
              onChange={setTagFilter}
              active={tagFilter !== 'all'}
              menuMinWidth={185}
              leadingIcon={<Hash className="h-3.5 w-3.5 text-brand-ink" />}
              options={tagDropdownOptions}
              className="min-h-[40px] shrink-0 rounded-xl text-xs"
            />

            {spaceMembers.length > 1 && scopeFilter !== 'mine' && (
              <SelectDropdown
                variant="toolbar"
                ariaLabel="Filter stats by member"
                value={memberFilter}
                onChange={setMemberFilter}
                active={memberFilter !== 'all'}
                menuMinWidth={190}
                options={[
                  {value: 'all', label: 'All Members'},
                  ...spaceMembers.map((m) => ({
                    value: m.uid,
                    label: m.isMe ? `${m.name} (You)` : m.name,
                  })),
                ]}
                className="min-h-[40px] shrink-0 rounded-xl text-xs"
              />
            )}
          </div>
        </div>

        {/* Non-Truncating Full-Width Custom Date Inputs */}
        {period === 'CUSTOM' && (
          <div
            data-insights-custom-dates
            className="flex flex-col sm:flex-row sm:items-center gap-2"
          >
            <input
              type="date"
              aria-label="Custom start date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="surface-card min-h-[40px] w-full sm:w-[196px] rounded-xl px-3 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20"
            />
            <span className="text-xs font-medium text-[#738291] dark:text-[#8A99A8] hidden sm:inline">
              to
            </span>
            <input
              type="date"
              aria-label="Custom end date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="surface-card min-h-[40px] w-full sm:w-[196px] rounded-xl px-3 text-xs font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9] focus:border-brand-ink focus:outline-none focus:ring-2 focus:ring-brand-ink/20"
            />
          </div>
        )}

        {/* Active interactive filter pills (Donut category / #Tag) */}
        {(selectedCategory || tagFilter !== 'all') && (
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-accent px-2.5 text-[11px] font-semibold text-brand-ink"
              >
                <span>Category: {selectedCategory}</span>
                <X className="h-3 w-3" />
              </button>
            )}
            {tagFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setTagFilter('all')}
                className="inline-flex min-h-[28px] items-center gap-1 rounded-full bg-accent px-2.5 text-[11px] font-semibold text-brand-ink"
              >
                <span>#{tagFilter}</span>
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Cashback Earned Strip */}
      {periodCashback.total > 0 && (
        <div className="surface-card rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 border border-[#1F7A5A]/15 dark:border-[#4ADEA8]/15 bg-[#F4FBF8] dark:bg-[#10221C]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="icon-squircle flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E3F5ED] dark:bg-[#16382B] text-[#1F7A5A] dark:text-[#4ADEA8]">
              <Gift className="h-4 w-4" weight="duotone" />
            </span>
            <p className="text-xs sm:text-sm font-semibold text-[#111820] dark:text-[#F1F5F9] leading-snug">
              Cashback earned ({periodLabel}) · {periodCashback.count}{' '}
              {periodCashback.count === 1 ? 'rebate' : 'rebates'}
            </p>
          </div>
          <span className="shrink-0 text-sm font-semibold tabular-nums text-[#1F7A5A] dark:text-[#4ADEA8]">
            <MoneyText
              value={formatCurrency(periodCashback.total, currency, {
                signed: true,
                masked: privacyMode,
              })}
            />
          </span>
        </div>
      )}

      {/* Full-Width 3-Column Desktop Grid (8 Upgraded Cards) */}
      <div
        data-insights-grid
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
      >
        {/* 1. Spending Over Time (with crisp sparse-data state if < 2 points) */}
        <section
          data-insight-card="spending-over-time"
          className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Spending Over Time
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#8A99A8] truncate">
                {selectedCategory ? `${selectedCategory} · ` : ''}
                Cumulative spend · {periodLabel}
              </p>
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
              <MoneyText value={formatCurrency(scopedTotalSpend, currency, {masked: privacyMode})} />
            </span>
          </div>

          <div className="h-52 w-full shrink-0">
            {activeSpendingDays < 2 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-2xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-center">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-brand-ink">
                  <TrendingUp className="h-4 w-4" />
                </span>
                {cumulativeSpendingData.length === 1 ? (
                  <>
                    <p className="mt-2.5 text-base font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                      <MoneyText
                        value={formatCurrency(cumulativeSpendingData[0].total, currency, {
                          masked: privacyMode,
                        })}
                      />
                    </p>
                    <p className="mt-0.5 text-xs text-[#738291] dark:text-[#8A99A8]">
                      Add expenses on 2+ days to see your trend.
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-[#738291] dark:text-[#8A99A8]">
                    No expenses recorded in {periodLabel} yet.
                  </p>
                )}
              </div>
            ) : (
              <EChartsAreaChart
                data={cumulativeSpendingData}
                config={spendingConfig}
                xDataKey="date"
                curveType="monotone"
                animation={shouldAnimateChart()}
                className="h-full w-full"
                chartOptions={spendingChartOptions}
              >
                <EChartsAreaChart.Grid />
                <EChartsAreaChart.XAxis dataKey="date" hideDots />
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
                  dataKey="total"
                  variant="gradient"
                  strokeVariant="solid"
                  strokeWidth={2.5}
                >
                  <EChartsAreaChart.ActiveDot variant="border" />
                </EChartsAreaChart.Area>
              </EChartsAreaChart>
            )}
          </div>
        </section>

        {/* 2. Category Breakdown Donut (interactive click-to-filter) */}
        <section
          data-insight-card="category-breakdown"
          className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col"
        >
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Category Breakdown
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#8A99A8]">
                <span className="sm:hidden">Tap a slice to filter</span>
                <span className="hidden sm:inline">Click a slice to filter</span> · {periodLabel}
              </p>
            </div>
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="min-h-[28px] rounded-xl bg-accent px-2.5 text-[11px] font-semibold text-brand-ink"
              >
                Reset
              </button>
            )}
          </div>

          {categoryBreakdown.rows.length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-2xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-xs text-[#738291] dark:text-[#8A99A8]">
              No category spend in {periodLabel}
            </div>
          ) : (
            (() => {
              const activeSlice = selectedCategory
                ? categoryBreakdown.rows.find((r) => r.name === selectedCategory) ?? null
                : null;
              return (
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(128px,0.86fr)_1.14fr] gap-3 items-center">
                  <div className="relative h-48 w-full">
                    <EChartsPieChart
                      data={categoryBreakdown.rows}
                      config={categoryConfig}
                      dataKey="value"
                      nameKey="key"
                      animation={shouldAnimateChart()}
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
                        cornerRadius={6}
                        paddingAngle={3}
                        isClickable
                      />
                      <EChartsPieChart.Tooltip variant="frosted-glass" roundness="xl" />
                    </EChartsPieChart>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-5">
                      <span className="max-w-[90px] truncate text-[11px] font-medium text-[#738291] dark:text-[#9A9AA3]">
                        {activeSlice ? activeSlice.name : 'Total'}
                      </span>
                      <span className="text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                        <MoneyText
                          value={formatCurrency(
                            activeSlice ? activeSlice.value : categoryBreakdown.totalSpend,
                            currency,
                            {compact: true, masked: privacyMode}
                          )}
                          muteCents={false}
                        />
                      </span>
                      {activeSlice && (
                        <span className="text-[10px] font-semibold tabular-nums text-brand-ink">
                          {activeSlice.pct.toFixed(0)}%
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1 max-h-48 overflow-y-auto overscroll-contain pr-0.5">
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
                          className={`no-press flex w-full min-h-[32px] items-center justify-between gap-2 rounded-xl px-2 text-left text-xs transition ${
                            isSelected
                              ? 'bg-accent text-brand-ink font-semibold'
                              : 'hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{backgroundColor: row.color}}
                            />
                            <span
                              dir="auto"
                              title={row.name}
                              className={`block min-w-0 flex-1 truncate leading-tight ${
                                isSelected
                                  ? 'text-brand-ink'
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
            })()
          )}
        </section>

        {/* 3. Top Merchants */}
        <section
          data-insight-card="top-merchants"
          className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col"
        >
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Top Merchants
            </h2>
            <p className="text-xs text-[#738291] dark:text-[#8A99A8] truncate">
              {selectedCategory
                ? `Inside ${selectedCategory}`
                : topMerchants.rows.length > 0
                  ? `Top ${Math.min(3, topMerchants.rows.length)} account for ${topMerchants.top3Share.toFixed(0)}% of spend`
                  : 'Highest spend destinations'}
            </p>
          </div>

          {topMerchants.rows.length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-2xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] text-xs text-[#738291] dark:text-[#8A99A8]">
              No merchants recorded yet
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {topMerchants.rows.map((m) => {
                const maxVal = topMerchants.rows[0].amount || 1;
                const widthPct = Math.max(6, (m.amount / maxVal) * 100);
                const cat = categoryById.get(m.categoryId);
                const catTone = cat
                  ? CATEGORY_COLOR_META[cat.color] ?? CATEGORY_COLOR_META.sage
                  : CATEGORY_COLOR_META.slate;
                return (
                  <div key={m.merchant} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] ${catTone.bg} ${catTone.text}`}
                        >
                          <CategoryIcon icon={cat?.icon ?? 'tag'} className="h-3 w-3" />
                        </span>
                        <span
                          dir="auto"
                          title={m.merchant}
                          className="truncate font-medium text-[#111820] dark:text-[#F1F5F9]"
                        >
                          {m.merchant}
                        </span>
                        <span className="shrink-0 text-[11px] text-[#738291] dark:text-[#8A99A8]">
                          {m.count}× · {Math.round(m.share)}%
                        </span>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                        <MoneyText value={formatCurrency(m.amount, currency, {masked: privacyMode})} />
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#978CE8] dark:bg-[#C1B8FA]"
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
          data-insight-card="income-vs-expenses"
          className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col"
        >
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Income vs. Expenses
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#8A99A8]">
                Money in vs. out · {periodLabel}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0 pt-0.5 text-[11px] font-medium text-[#4E5D6C] dark:text-[#9AA8B6]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{backgroundColor: cfActive.pos}}
                />
                Income
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{backgroundColor: cfActive.neg}}
                />
                Expenses
              </span>
            </div>
          </div>

          <div className="h-52 w-full shrink-0">
            <EChartsBarChart
              data={monthlySeries}
              config={incomeExpenseConfig}
              xDataKey="month"
              barRadius={8}
              animation={shouldAnimateChart()}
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
              <EChartsBarChart.Bar dataKey="income" variant="gradient" radius={8} flatBottom barMaxWidth={30} enableHoverHighlight />
              <EChartsBarChart.Bar dataKey="expenses" variant="gradient" radius={8} flatBottom barMaxWidth={30} enableHoverHighlight />
            </EChartsBarChart>
          </div>
        </section>

        {/* 5. Net Cash Flow */}
        <section
          data-insight-card="net-cash-flow"
          className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Net Cash Flow
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#8A99A8]">
                Left over each month · {periodLabel}
              </p>
            </div>
            <span
              className={`shrink-0 text-xs font-semibold tabular-nums ${
                isPositiveNet ? 'text-cf-pos' : 'text-cf-neg'
              }`}
            >
              <MoneyText
                value={formatCurrency(periodNetSummary.net, currency, {
                  signed: true,
                  compact: Math.abs(periodNetSummary.net) >= 100_000,
                  masked: privacyMode,
                })}
              />
            </span>
          </div>

          <div className="h-52 w-full shrink-0">
            {netCashflowData.length < 2 ? (
              <div className="flex h-full flex-col items-center justify-center rounded-2xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-center">
                <p
                  className={`text-lg font-semibold tabular-nums ${
                    isPositiveNet ? 'text-cf-pos' : 'text-cf-neg'
                  }`}
                >
                  <MoneyText
                    value={formatCurrency(periodNetSummary.net, currency, {
                      signed: true,
                      masked: privacyMode,
                    })}
                  />
                </p>
                <p className="mt-1 text-xs text-[#738291] dark:text-[#8A99A8]">
                  Switch to 3M or 6M to compare net flow across multiple months.
                </p>
              </div>
            ) : (
              <EChartsAreaChart
                data={netCashflowData}
                config={netCashflowConfig}
                xDataKey="month"
                curveType="monotone"
                animation={shouldAnimateChart()}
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
                <EChartsAreaChart.Area
                  dataKey="net"
                  variant="solid"
                  strokeVariant="solid"
                  strokeWidth={2.5}
                >
                  <EChartsAreaChart.ActiveDot variant="border" />
                </EChartsAreaChart.Area>
              </EChartsAreaChart>
            )}
          </div>
        </section>

        {/* 6. Savings Rate (with dashed 20% benchmark) */}
        <section
          data-insight-card="savings-rate"
          className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col"
        >
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Savings Rate
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#8A99A8]">
                20% target · {periodLabel}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-bold tabular-nums ${
                periodNetSummary.rate >= 20
                  ? 'bg-cf-pos-soft text-cf-pos'
                  : periodNetSummary.rate >= 0
                    ? 'bg-[#FDF4E6] dark:bg-[#312412] text-cf-warn'
                    : 'bg-cf-neg-soft text-cf-neg'
              }`}
            >
              {privacyMode
                ? '••%'
                : `${periodNetSummary.rate > 0 ? '↗ ' : periodNetSummary.rate < 0 ? '↘ ' : ''}${periodNetSummary.rate.toFixed(0)}%`}
            </span>
          </div>

          <div className="h-52 w-full shrink-0">
            <EChartsComposedChart
              data={savingsRateData}
              config={savingsRateConfig}
              xDataKey="month"
              animation={shouldAnimateChart()}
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
                  barMaxWidth: 32,
                  data: savingsRateBarsData,
                  markLine: {
                    silent: true,
                    symbol: ['none', 'none'],
                    animation: false,
                    z: 20,
                    lineStyle: {
                      width: 1.75,
                      type: [5, 4],
                      color: cfActive.pos,
                      opacity: 0.9,
                    },
                    label: {
                      show: !privacyMode,
                      position: 'end',
                      formatter: '20%',
                      distance: 6,
                      color: cfActive.pos,
                      fontSize: 10,
                      fontWeight: 600,
                      fontFamily: CHART_FONT_FAMILY,
                    },
                    data: [{yAxis: 20}],
                  },
                }}
              />
            </EChartsComposedChart>
          </div>
        </section>
      </div>

      {/* Balanced 2-Column (50/50) Bottom Row on Desktop: Budget Pace + Tag Leaderboard */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 7. Budget Pace (Planned vs Actual by Parent Group + Day-of-Month Pace Marker) */}
        <section
          data-insight-card="budget-pace"
          className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col"
        >
          <div className="flex items-start justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
                Budget Pace
              </h2>
              <p className="text-xs text-[#738291] dark:text-[#8A99A8] inline-flex flex-wrap items-center gap-1.5">
                <span>Planned vs. actual</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Day {budgetPace.day}/{budgetPace.daysInMonth} pace
                </span>
              </p>
            </div>
            {budgetPace.totalPlanned > 0 && (() => {
              const overallPct = Math.round((budgetPace.totalActual / budgetPace.totalPlanned) * 100);
              return (
                <span
                  className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-semibold tabular-nums ${
                    overallPct > 100
                      ? 'bg-cf-neg-soft text-cf-neg'
                      : overallPct >= 80
                        ? 'bg-[#FDF4E6] dark:bg-[#312412] text-cf-warn'
                        : 'bg-[#F2F0FE] dark:bg-[var(--surface-elevated)] text-[#4E5D6C] dark:text-[#D5CFFF]'
                  }`}
                >
                  {privacyMode ? '••%' : `${overallPct}%`}
                </span>
              );
            })()}
          </div>

          {budgetPace.rows.length === 0 ? (
            <div className="flex h-52 flex-col items-center justify-center rounded-2xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-brand-ink">
                <Target className="h-4 w-4" />
              </span>
              <p className="mt-2.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                No monthly limits set yet
              </p>
              <p className="mt-0.5 text-[11px] text-[#738291] dark:text-[#8A99A8]">
                Set allowances in Budget to track your daily spend pace here.
              </p>
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {budgetPace.rows.map((row) => {
                const isOver = row.actual > row.planned;
                const isNear = !isOver && row.pct >= 80;
                const tone = CATEGORY_COLOR_META[row.color] ?? CATEGORY_COLOR_META.sage;
                const barClass = isOver
                  ? 'bg-cf-neg'
                  : isNear
                    ? 'bg-cf-warn'
                    : tone.bar;
                return (
                  <div key={row.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${tone.bg} ${tone.text}`}
                        >
                          <CategoryIcon icon={row.icon} className="h-3 w-3" />
                        </span>
                        <span className="truncate font-medium text-[#111820] dark:text-[#F1F5F9]">
                          {row.name}
                        </span>
                      </div>
                      <span className="shrink-0 tabular-nums text-[11px]">
                        <strong
                          className={
                            isOver
                              ? 'font-semibold text-cf-neg'
                              : 'font-semibold text-[#111820] dark:text-[#F1F5F9]'
                          }
                        >
                          <MoneyText
                            value={formatCurrency(row.actual, currency, {
                              compact: row.actual >= 100_000,
                              masked: privacyMode,
                            })}
                          />
                        </strong>
                        <span className="text-[#6E6C7A] dark:text-[#9A9AA3]">
                          {' '}
                          /{' '}
                          <MoneyText
                            value={formatCurrency(row.planned, currency, {
                              compact: row.planned >= 100_000,
                              masked: privacyMode,
                            })}
                            muteCents={false}
                          />
                        </span>
                      </span>
                    </div>
                    <div className="relative h-2 w-full rounded-full bg-[#EAE7F5] dark:bg-[var(--surface-elevated)]">
                      <div className="h-full w-full overflow-hidden rounded-full">
                        {row.pct > 0 && (
                          <div
                            className={`h-full w-full origin-left rounded-full transition-transform duration-150 ${barClass}`}
                            style={{transform: `scaleX(${Math.min(1, Math.max(0.02, row.pct / 100))})`}}
                          />
                        )}
                      </div>
                      <span
                        title={`Day ${budgetPace.day} of ${budgetPace.daysInMonth} pace`}
                        className="pointer-events-none absolute -top-0.5 h-3 w-[2px] -translate-x-1/2 rounded-full bg-[#111820]/55 dark:bg-white/65"
                        style={{left: `${budgetPace.pacePct}%`}}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 8. Tag Leaderboard */}
        <section
          data-insight-card="tag-leaderboard"
          className="surface-card rounded-[24px] p-4 sm:p-5 flex flex-col"
        >
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-[#111820] dark:text-[#F1F5F9]">
              Top Tags
            </h2>
            <p className="text-xs text-[#738291] dark:text-[#8A99A8]">
              Top #tags by spend · <span className="sm:hidden">tap</span>
              <span className="hidden sm:inline">click</span> to filter
            </p>
          </div>

          {tagLeaderboard.length === 0 ? (
            <div className="flex h-52 flex-col items-center justify-center rounded-2xl bg-[#F8F7FC] dark:bg-[var(--surface-input)] px-4 text-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-brand-ink">
                <Hash className="h-4 w-4" />
              </span>
              <p className="mt-2.5 text-xs font-semibold text-[#111820] dark:text-[#F1F5F9]">
                No #tags tracked in {periodLabel}
              </p>
              <p className="mt-0.5 text-[11px] text-[#738291] dark:text-[#8A99A8]">
                Try adding #commute, #dates, #coffee, or #late-tax in New Entry.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 flex-1">
              {tagLeaderboard.map((row) => {
                const maxVal = tagLeaderboard[0].amount || 1;
                const widthPct = Math.max(8, (row.amount / maxVal) * 100);
                const active = tagFilter === row.tag;
                return (
                  <button
                    key={row.tag}
                    type="button"
                    onClick={() => {
                      triggerHaptic('selection');
                      setTagFilter((prev) => (prev === row.tag ? 'all' : row.tag));
                    }}
                    className={`w-full rounded-xl p-1.5 -mx-1.5 text-left transition ${
                      active ? 'bg-accent/70' : 'hover:bg-[#F8F7FC] dark:hover:bg-[#2A2B2E]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                        <span
                          title={`#${row.tag}`}
                          className="block min-w-0 truncate font-semibold text-brand-ink"
                        >
                          #{row.tag}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-[11px] text-[#738291] dark:text-[#8A99A8]">
                          · {row.count} {row.count === 1 ? 'entry' : 'entries'}
                        </span>
                      </div>
                      <span className="shrink-0 font-medium tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                        <MoneyText value={formatCurrency(row.amount, currency, {masked: privacyMode})} />
                      </span>
                    </div>
                    <div className="mt-1 h-2 w-full rounded-full bg-[#F1F0F6] dark:bg-[var(--surface-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#978CE8] dark:bg-[#C1B8FA]"
                        style={{width: `${widthPct}%`}}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
