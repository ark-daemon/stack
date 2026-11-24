import React, {useMemo, useState} from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {motion} from 'motion/react';
import {SelectDropdown} from '../components/SelectDropdown';
import {useFinance} from '../context/FinanceContext';
import {FLUID_SPRINGS} from '../lib/fluidPhysics';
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

type PeriodWindow = '1M' | '3M' | '6M' | '1Y';

const PERIOD_MONTHS: Record<PeriodWindow, number> = {
  '1M': 1,
  '3M': 3,
  '6M': 6,
  '1Y': 12,
};

const PALETTE = ['#5B3FD1', '#2E7FB5', '#C48228', '#7C5CE8', '#C84B59', '#288B90', '#9E56AC', '#5C6B7A'];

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
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all');
  const [memberFilter, setMemberFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [mobileSection, setMobileSection] = useState<'spending' | 'cashflow' | 'upcoming'>('spending');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const currentMonth = getCurrentMonthKey();

  const monthKeys = useMemo(() => {
    const count = PERIOD_MONTHS[period];
    const list: string[] = [];
    for (let i = count - 1; i >= 0; i--) {
      list.push(shiftMonthKey(currentMonth, -i));
    }
    return list;
  }, [period, currentMonth]);

  const monthSet = useMemo(() => new Set(monthKeys), [monthKeys]);

  const filteredTx = useMemo(() => {
    return transactions.filter((t) => {
      if (t.type === 'transfer') return false;
      if (!monthSet.has(t.monthKey)) return false;
      if (scopeFilter === 'mine' && t.scope === 'together') return false;
      if (scopeFilter === 'together' && t.scope !== 'together') return false;
      if (memberFilter !== 'all' && t.ownerId !== memberFilter) return false;
      if (accountFilter !== 'all' && t.accountId !== accountFilter) return false;
      return true;
    });
  }, [transactions, monthSet, scopeFilter, memberFilter, accountFilter]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.name, CATEGORY_COLOR_META[c.color].hex));
    return map;
  }, [categories]);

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
      .sort((a, b) => b.value - a.value);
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

  // 4, 5, 6. Monthly series: Income vs Expenses, Net Cash Flow, Savings Rate
  const monthlySeries = useMemo(() => {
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
  }, [monthKeys, filteredTx, convertToBase, currency]);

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

  const fmtVal = (v: unknown) =>
    formatCurrency(Number(v ?? 0), currency, {masked: privacyMode});

  const isDark = theme === 'dark';
  const gridStroke = isDark ? '#262338' : '#E2E0EC';
  const tooltipContentStyle = {
    borderRadius: 16,
    borderColor: isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 34, 0.085)',
    backgroundColor: isDark ? 'rgba(20, 18, 31, 0.94)' : 'rgba(255, 255, 255, 0.94)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
    color: isDark ? '#F1F5F9' : '#111820',
    fontSize: 12,
    boxShadow: isDark
      ? '0 14px 32px -8px rgba(0, 0, 0, 0.6)'
      : '0 10px 28px -8px rgba(15, 23, 34, 0.14)',
  };
  const tooltipLabelStyle = {color: isDark ? '#9AA8B6' : '#4E5D6C', fontWeight: 600};
  const tooltipItemStyle = {color: isDark ? '#F1F5F9' : '#111820'};

  return (
    <div className="space-y-6">
      {/* Header + Global Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="hidden lg:block text-2xl sm:text-3xl font-semibold tracking-tight text-[#111820] dark:text-[#F1F5F9]">
            Insights
          </h1>
          <p className="lg:mt-1 text-xs sm:text-sm text-[#4E5D6C] dark:text-[#9AA8B6]">
            Spending velocity, merchant concentration, cashflow trends, and savings rate
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
          <div className="grid grid-cols-4 sm:inline-flex rounded-2xl surface-card p-1">
            {(['1M', '3M', '6M', '1Y'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  if (period !== p) triggerHaptic('selection');
                  setPeriod(p);
                }}
                className={`relative min-h-[38px] rounded-xl px-3 font-mono text-xs font-medium transition-colors ${
                  period === p
                    ? 'text-white'
                    : 'text-[#4E5D6C] dark:text-[#9AA8B6] hover:text-[#111820] dark:hover:text-white'
                }`}
              >
                {period === p && (
                  <motion.span
                    layoutId="insights-period-pill"
                    transition={FLUID_SPRINGS.indicator}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl bg-[#5B3FD1]"
                  />
                )}
                <span className="relative z-10">{p}</span>
              </button>
            ))}
          </div>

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
      <div className="lg:hidden sticky top-[52px] z-20 -mx-4 px-4 py-2 bg-[#F7F7FA]/86 dark:bg-[#0C0B12]/86 backdrop-blur-xl">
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
              className={`relative min-h-[38px] rounded-xl px-2 text-xs font-medium transition-colors ${
                mobileSection === sec.id
                  ? 'text-white'
                  : 'text-[#4E5D6C] dark:text-[#9AA8B6]'
              }`}
            >
              {mobileSection === sec.id && (
                <motion.span
                  layoutId="insights-mobile-sec-pill"
                  transition={FLUID_SPRINGS.indicator}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-xl bg-[#5B3FD1]"
                />
              )}
              <span className="relative z-10">{sec.label}</span>
            </button>
          ))}
        </div>
      </div>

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
              <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Cumulative expense curve · {period}</p>
            </div>
            <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-[#C84050] dark:text-[#F87D8A]">
              {formatCurrency(categoryBreakdown.totalSpend, currency, {masked: privacyMode})}
            </span>
          </div>

          <div className="h-52 sm:h-56">
            {cumulativeSpendingData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#738291] dark:text-[#6E7E8F]">
                No expenses recorded in this period
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={cumulativeSpendingData} margin={{top: 4, right: 6, left: 0, bottom: 0}}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.6} />
                  <XAxis dataKey="date" tick={{fontSize: 10, fill: '#738291'}} tickLine={false} axisLine={false} minTickGap={18} />
                  <YAxis
                    tick={{fontSize: 10, fill: '#738291'}}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(v) =>
                      formatCurrency(Number(v ?? 0), currency, {compact: true, masked: privacyMode})
                    }
                    width={48}
                  />
                  <Tooltip
                    formatter={(v) => [fmtVal(v), 'Cumulative Spend']}
                    contentStyle={tooltipContentStyle}
                    labelStyle={tooltipLabelStyle}
                    itemStyle={tooltipItemStyle}
                  />
                  <Line
                    type="monotone"
                    dataKey="total"
                    stroke="#C84050"
                    strokeWidth={2.5}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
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
                Tap a category or slice to inspect · {period}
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
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categoryBreakdown.rows}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={82}
                        paddingAngle={2}
                        onClick={(entry) => {
                          const catName = entry?.name;
                          if (!catName) return;
                          setSelectedCategory((prev) => (prev === catName ? null : catName));
                        }}
                      >
                        {categoryBreakdown.rows.map((entry) => {
                          const dimmed = activeSlice !== null && activeSlice.name !== entry.name;
                          return (
                            <Cell
                              key={entry.name}
                              fill={entry.color}
                              opacity={dimmed ? 0.28 : 1}
                              style={{cursor: 'pointer'}}
                            />
                          );
                        })}
                      </Pie>
                      <Tooltip
                        formatter={(v) => [fmtVal(v), 'Spent']}
                        contentStyle={tooltipContentStyle}
                        labelStyle={tooltipLabelStyle}
                        itemStyle={tooltipItemStyle}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                    <span className="max-w-[96px] truncate text-[10px] uppercase tracking-wider text-[#738291] dark:text-[#6E7E8F]">
                      {activeSlice ? activeSlice.name : 'Total'}
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                      {formatCurrency(
                        activeSlice ? activeSlice.value : categoryBreakdown.totalSpend,
                        currency,
                        {compact: true, masked: privacyMode},
                      )}
                    </span>
                    {activeSlice && (
                      <span className="font-mono text-[10px] font-medium tabular-nums text-[#5B3FD1] dark:text-[#A78BFA]">
                        {activeSlice.pct.toFixed(0)}%
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                  {categoryBreakdown.rows.slice(0, 6).map((row) => {
                    const isSelected = activeSlice?.name === row.name;
                    return (
                      <button
                        key={row.name}
                        type="button"
                        onClick={() =>
                          setSelectedCategory((prev) => (prev === row.name ? null : row.name))
                        }
                        aria-pressed={isSelected}
                        className={`no-press flex w-full min-h-[38px] items-center justify-between gap-2 rounded-xl px-2.5 text-left text-xs transition ${
                          isSelected
                            ? 'bg-[#F3F0FF] dark:bg-[#221B3D] text-[#5B3FD1] dark:text-[#A78BFA]'
                            : 'hover:bg-[#F8F7FC] dark:hover:bg-[#1C192B]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{backgroundColor: row.color}}
                          />
                          <span
                            className={`truncate ${
                              isSelected
                                ? 'font-semibold text-[#5B3FD1] dark:text-[#A78BFA]'
                                : 'text-[#4E5D6C] dark:text-[#CBD5E1]'
                            }`}
                          >
                            {row.name}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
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
              {topMerchants.rows.length > 0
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
                      <span className="truncate font-medium text-[#111820] dark:text-[#F1F5F9]">
                        {m.merchant}{' '}
                        <span className="font-normal text-[#738291] dark:text-[#6E7E8F]">· {m.count}×</span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                        {formatCurrency(m.amount, currency, {masked: privacyMode})}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F1F0F6] dark:bg-[#1C192B] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#5B3FD1] dark:bg-[#A78BFA]"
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
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} barGap={4} margin={{top: 4, right: 6, left: 0, bottom: 0}}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.6} />
                <XAxis dataKey="month" tick={{fontSize: 10, fill: '#738291'}} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{fontSize: 10, fill: '#738291'}}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) =>
                    formatCurrency(Number(v ?? 0), currency, {compact: true, masked: privacyMode})
                  }
                  width={48}
                />
                <Tooltip
                  formatter={(v, name) => [fmtVal(v), name === 'income' ? 'Income' : 'Expenses']}
                  contentStyle={tooltipContentStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                />
                <Bar dataKey="income" fill="#1F7A5A" radius={[6, 6, 0, 0]} maxBarSize={26} />
                <Bar dataKey="expenses" fill="#C84050" radius={[6, 6, 0, 0]} maxBarSize={26} />
              </BarChart>
            </ResponsiveContainer>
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
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{top: 4, right: 6, left: 0, bottom: 0}}>
                <defs>
                  <linearGradient id="netCashGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1F7A5A" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#1F7A5A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.6} />
                <XAxis dataKey="month" tick={{fontSize: 10, fill: '#738291'}} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{fontSize: 10, fill: '#738291'}}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) =>
                    formatCurrency(Number(v ?? 0), currency, {compact: true, masked: privacyMode})
                  }
                  width={48}
                />
                <ReferenceLine y={0} stroke="#738291" strokeDasharray="3 3" />
                <Tooltip
                  formatter={(v) => [fmtVal(v), 'Net Cash Flow']}
                  contentStyle={tooltipContentStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                />
                <Area
                  type="monotone"
                  dataKey="net"
                  stroke="#1F7A5A"
                  strokeWidth={2.5}
                  fill="url(#netCashGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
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
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{top: 4, right: 6, left: 0, bottom: 0}}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} opacity={0.6} />
                <XAxis dataKey="month" tick={{fontSize: 10, fill: '#738291'}} tickLine={false} axisLine={false} />
                <YAxis
                  tick={{fontSize: 10, fill: '#738291'}}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => `${Number(v ?? 0)}%`}
                  width={40}
                />
                <ReferenceLine y={20} stroke="#1F7A5A" strokeDasharray="4 4" />
                <Tooltip
                  formatter={(v) => [`${Number(v ?? 0).toFixed(1)}%`, 'Savings Rate']}
                  contentStyle={tooltipContentStyle}
                  labelStyle={tooltipLabelStyle}
                  itemStyle={tooltipItemStyle}
                />
                <Bar dataKey="savingsRate" radius={[6, 6, 0, 0]} maxBarSize={34}>
                  {monthlySeries.map((entry, idx) => (
                    <Cell
                      key={idx}
                      fill={entry.savingsRate >= 20 ? '#1F7A5A' : entry.savingsRate >= 0 ? '#B87318' : '#C84050'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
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
            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-[#4E5D6C] dark:text-[#9AA8B6]">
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
                      <p className="truncate text-sm font-medium text-[#111820] dark:text-[#F1F5F9]">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">
                        {overdue ? 'Overdue · ' : ''}
                        {formatShortDate(item.nextDueDate)} · {item.categoryName}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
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
            <p className="text-xs text-[#738291] dark:text-[#6E7E8F]">Top #tags across transactions · {period}</p>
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
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-medium text-[#5B3FD1] dark:text-[#A78BFA]">
                        #{row.tag}{' '}
                        <span className="font-sans text-[#738291] dark:text-[#6E7E8F]">· {row.count} entries</span>
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-[#111820] dark:text-[#F1F5F9]">
                        {formatCurrency(row.amount, currency, {masked: privacyMode})}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-[#F1F0F6] dark:bg-[#1C192B] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#5B3FD1] dark:bg-[#A78BFA]"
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
