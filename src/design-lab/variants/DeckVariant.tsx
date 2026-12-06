import React, {useState} from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  Bell,
  Calendar,
  Check,
  Gift,
  Home,
  LayoutGrid,
  Play,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Wallet,
} from '../../components/icons';
import {AccountLogo} from '../../components/AccountLogo';
import {CategoryIcon, StakdMark} from '../../components/CategoryIcon';
import {
  formatPeso,
  LAB_ACCOUNTS,
  LAB_BILLS,
  LAB_DAILY_SPEND_14D,
  LAB_RECEIVABLES,
  LAB_ROUTINES,
  LAB_SUMMARY,
  LAB_TRANSACTIONS,
  type LabVariantProps,
} from '../labData';

const DOCK_ITEMS = [
  {id: 'home', label: 'Deck', icon: Home},
  {id: 'wallets', label: 'Wallets', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills & Routines', icon: Repeat},
  {id: 'more', label: 'More', icon: LayoutGrid},
] as const;

/**
 * CONCEPT 3: STAKD DECK
 * Floating Bottom Pill Dock even on Desktop (macOS / Apple Wallet energy) +
 * Deep Indigo Hero Centerpiece + 14-Day Daily Spend Pulse Bars + Tactile Bank Stack + Asymmetric Bento Grid.
 */
export const DeckVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
}) => {
  const [activeDock, setActiveDock] = useState<string>('home');
  const [heroMode, setHeroMode] = useState<'cash' | 'networth'>('cash');
  const [paidIds, setPaidIds] = useState<string[]>([]);

  const maxDaily = Math.max(...LAB_DAILY_SPEND_14D.map((d) => d.amount));

  return (
    <div className="relative min-h-full bg-[#F5F4FA] dark:bg-[#0A0912] text-[#141224] dark:text-[#F4F3FB] flex flex-col">
      {/* AIRY MINIMAL HEADER (No sidebar, no clutter) */}
      <header className={`mx-auto w-full flex items-center justify-between ${isMobile ? 'px-4 pt-4 pb-2' : 'max-w-[1120px] px-6 pt-6 pb-2'}`}>
        <div className="flex items-center gap-2.5">
          <StakdMark className="h-8 w-8" />
          <div>
            <p className="font-display text-sm font-bold leading-tight">Hey {LAB_SUMMARY.userName}</p>
            <p className="text-[11px] text-[#76728C]">{LAB_SUMMARY.dateLabel} · {LAB_SUMMARY.spaceName}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAction('Opened search')}
            className="inline-flex h-9 items-center gap-2 rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#161425] px-3.5 text-xs text-[#76728C] hover:text-[#141224]"
          >
            <Search className="h-3.5 w-3.5" />
            {!isMobile && <span>Search wallets, bills, tags</span>}
          </button>
          <button
            type="button"
            onClick={() => onAction('Opened alerts')}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#161425] text-[#514E66] dark:text-[#C4C0DB]"
          >
            <Bell className="h-4 w-4" />
            <span className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-[#E04F5F]" />
          </button>
        </div>
      </header>

      {/* ASYMMETRIC BENTO DECK */}
      <main
        className={`mx-auto w-full flex-1 ${
          isMobile ? 'px-4 pt-3 pb-6 space-y-3.5' : 'max-w-[1120px] px-6 pt-4 pb-6'
        }`}
      >
        <div className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-12'}`}>
          {/* HERO BENTO TILE: Soft Lilac Signature Card */}
          <div
            className={`${
              isMobile ? '' : 'col-span-7'
            } relative overflow-hidden rounded-[28px] border border-[#5F5296]/[0.14] dark:border-white/[0.1] bg-gradient-to-br from-[#F2F2FF] via-[#E6E6FF] to-[#D6D6FF] dark:from-[#241E42] dark:via-[#1C1834] dark:to-[#151226] p-6 text-[#232436] dark:text-white shadow-[0_14px_34px_-22px_rgba(95,82,150,0.32)]`}
          >
            <div className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-white/45 dark:bg-[#D6D6FF]/15 blur-3xl" />

            <div className="relative flex items-center justify-between gap-2">
              <div className="inline-flex rounded-full bg-white/75 dark:bg-white/[0.09] p-0.5 text-[11px] font-semibold border border-[#5F5296]/[0.1]">
                <button
                  type="button"
                  onClick={() => setHeroMode('cash')}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    heroMode === 'cash'
                      ? 'bg-[#D6D6FF] text-[#34364A] shadow-xs'
                      : 'text-[#5A5775] dark:text-white/75 hover:text-[#232436]'
                  }`}
                >
                  Ready Cash
                </button>
                <button
                  type="button"
                  onClick={() => setHeroMode('networth')}
                  className={`rounded-full px-3 py-1 transition-colors ${
                    heroMode === 'networth'
                      ? 'bg-[#D6D6FF] text-[#34364A] shadow-xs'
                      : 'text-[#5A5775] dark:text-white/75 hover:text-[#232436]'
                  }`}
                >
                  Net Worth
                </button>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/80 dark:bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]">
                <ArrowUpRight className="h-3 w-3" />
                {LAB_SUMMARY.netWorthPct}
              </span>
            </div>

            <div className="relative mt-5">
              <p className="text-xs font-medium text-[#54526E] dark:text-white/70">
                {heroMode === 'cash' ? 'Across 4 liquid accounts' : 'Cash + Investments minus Debt'}
              </p>
              <h1 className="mt-1 font-display text-4xl sm:text-[42px] font-bold tabular-nums tracking-tight text-[#1E1F30] dark:text-white">
                {formatPeso(heroMode === 'cash' ? LAB_SUMMARY.liquidCash : LAB_SUMMARY.netWorth, hideBalances)}
              </h1>
            </div>

            {showSafeToSpend && (
              <div className="relative mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/75 dark:bg-white/[0.08] border border-[#5F5296]/[0.12] dark:border-white/[0.1] px-4 py-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <Sparkles className="h-3.5 w-3.5 text-[#5F5296] dark:text-[#D6D6FF]" />
                  <span className="text-[#54526E] dark:text-white/75">Safe to Spend:</span>
                  <strong className="tabular-nums font-bold text-[#1E1F30] dark:text-white">
                    {formatPeso(LAB_SUMMARY.safeToSpend, hideBalances)}
                  </strong>
                </div>
                <span className="text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]">{LAB_SUMMARY.paydayLabel}</span>
              </div>
            )}

            <div className="relative mt-5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onAction('Opened Quick Entry')}
                className="inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-[#FAF9FF] px-4 py-2 text-xs font-semibold text-[#34364A] shadow-xs border border-[#5F5296]/[0.14]"
              >
                <Plus className="h-3.5 w-3.5" weight="bold" />
                <span>Log Expense</span>
              </button>
              <button
                type="button"
                onClick={() => onAction('Opened Payday Split')}
                className="rounded-full bg-white/60 hover:bg-white/85 dark:bg-white/[0.1] px-3.5 py-2 text-xs font-semibold text-[#34364A] dark:text-white"
              >
                Split Payday
              </button>
              <button
                type="button"
                onClick={() => onAction('Opened Check Balance')}
                className="rounded-full bg-white/60 hover:bg-white/85 dark:bg-white/[0.1] px-3.5 py-2 text-xs font-semibold text-[#34364A] dark:text-white"
              >
                Check Balance
              </button>
            </div>
          </div>

          {/* RIGHT TOP BENTO: 14-DAY SPEND PULSE BARS (Visual rhythm instead of text rows) */}
          <div
            className={`${
              isMobile ? '' : 'col-span-5'
            } rounded-[28px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 flex flex-col justify-between`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#514E66] dark:text-[#C4C0DB]">
                  14-Day Spending Pulse
                </span>
                <span className="rounded-full bg-[#E9F8F1] dark:bg-[#143025] px-2 py-0.5 text-[10px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                  {LAB_SUMMARY.savingsRate}% saved
                </span>
              </div>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                {formatPeso(LAB_SUMMARY.expensesMonth, hideBalances)}
                <span className="ml-1.5 text-xs font-medium text-[#76728C]">spent in Dec</span>
              </p>
            </div>

            {/* 14 crisp vertical rounded bars */}
            <div className="mt-5 flex items-end justify-between gap-1.5 h-24">
              {LAB_DAILY_SPEND_14D.map((d, idx) => {
                const pct = Math.max(14, Math.round((d.amount / maxDaily) * 100));
                const isToday = idx === LAB_DAILY_SPEND_14D.length - 1;
                return (
                  <div key={d.day} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div
                      title={`Dec ${d.day}: ${formatPeso(d.amount)}`}
                      className={`w-full rounded-t-lg rounded-b-sm transition-all ${
                        isToday
                          ? 'bg-[#5F5296] dark:bg-[#D6D6FF]'
                          : 'bg-[#E6E4F7] dark:bg-[#292347] hover:bg-[#C6C2F5]'
                      }`}
                      style={{height: `${pct}%`}}
                    />
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-[#76728C] pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
              <span>In: <strong className="text-[#187954] dark:text-[#6EE7B7] tabular-nums">+{formatPeso(LAB_SUMMARY.incomeMonth, hideBalances, true)}</strong></span>
              <span className="inline-flex items-center gap-1 text-[#187954] dark:text-[#6EE7B7] font-medium">
                <Gift className="h-3 w-3" />
                +{formatPeso(LAB_SUMMARY.cashbackMonth, hideBalances)} rebates
              </span>
            </div>
          </div>

          {/* ROW 2 LEFT: TACTILE BANK STACK */}
          <div
            className={`${
              isMobile ? '' : 'col-span-4'
            } rounded-[26px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-3`}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold">Wallet Stack</h2>
              <button
                type="button"
                onClick={() => onAction('Opened Wallets')}
                className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
              >
                All 4
              </button>
            </div>
            <div className="space-y-2">
              {LAB_ACCOUNTS.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onAction(`Inspecting ${acc.name}`)}
                  className="w-full flex items-center justify-between gap-2.5 rounded-2xl bg-[#F8F7FD] dark:bg-[#191629] border border-[#15102A]/[0.06] dark:border-white/[0.07] px-3 py-2.5 text-left hover:border-[#5F5296]/35"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AccountLogo name={acc.name} institution={acc.institution} accountType={acc.type} size="sm" />
                    <span className="text-xs font-semibold truncate">{acc.name}</span>
                  </div>
                  <span className="text-xs font-bold tabular-nums shrink-0">
                    {formatPeso(acc.balance, hideBalances)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* ROW 2 CENTER: QUICK ROUTINES + BILLS DUE */}
          <div
            className={`${
              isMobile ? '' : 'col-span-4'
            } rounded-[26px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-4`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold">Tap to Run</h2>
                <span className="text-[11px] font-semibold text-[#5F5296] dark:text-[#C4BFFF]">Routines</span>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {LAB_ROUTINES.slice(0, 2).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onAction(`Logged "${r.name}"`)}
                    className="flex items-center justify-between rounded-2xl bg-[#F5F4FD] dark:bg-[#1D1933] px-3.5 py-2.5 hover:bg-[#ECEAFE] dark:hover:bg-[#272047]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CategoryIcon icon={r.icon} className="h-4 w-4 text-[#5F5296] dark:text-[#D6D6FF]" />
                      <div className="text-left min-w-0">
                        <p className="text-xs font-semibold truncate">{r.name}</p>
                        <p className="text-[10px] text-[#76728C]">{r.subtitle}</p>
                      </div>
                    </div>
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A]">
                      <Play className="h-3 w-3" weight="fill" />
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[#5F5296]" />
                  Next Bill
                </span>
                <span className="text-[11px] text-[#187954] dark:text-[#6EE7B7] font-semibold">
                  Owed: {formatPeso(1670, hideBalances)}
                </span>
              </div>
              {LAB_BILLS.slice(0, 1).map((bill) => {
                const paid = paidIds.includes(bill.id);
                return (
                  <div key={bill.id} className="flex items-center justify-between rounded-2xl bg-[#F4F3FE] dark:bg-[#1F1B36] px-3 py-2.5 text-xs border border-[#5F5296]/[0.1]">
                    <div>
                      <p className={`font-semibold ${paid ? 'line-through opacity-50' : ''}`}>{bill.name}</p>
                      <p className="text-[10px] text-[#5F5296] dark:text-[#C4BFFF]">{bill.dueLabel}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPaidIds((p) => (p.includes(bill.id) ? p.filter((x) => x !== bill.id) : [...p, bill.id]));
                        onAction(paid ? `Unmarked ${bill.name}` : `Paid ${bill.name}`);
                      }}
                      className="rounded-full bg-white dark:bg-[#14121F] px-2.5 py-1 font-bold text-[#141224] dark:text-white shadow-xs"
                    >
                      {paid ? <Check className="h-3.5 w-3.5 text-[#187954]" /> : formatPeso(bill.amount, hideBalances)}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ROW 2 RIGHT: RECENT FEED */}
          <div
            className={`${
              isMobile ? '' : 'col-span-4'
            } rounded-[26px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-3`}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold">Latest Activity</h2>
              <button
                type="button"
                onClick={() => onAction('Opened Activity')}
                className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
              >
                See all
              </button>
            </div>
            <div className="space-y-2.5">
              {LAB_TRANSACTIONS.slice(0, 4).map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F4F3FA] dark:bg-[#1F1C33] text-[#5F5296] dark:text-[#D6D6FF]">
                      <CategoryIcon icon={tx.categoryIcon} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{tx.merchant}</p>
                      <p className="text-[10px] text-[#76728C] truncate">{tx.accountName} · {tx.timeLabel}</p>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold tabular-nums shrink-0 ${
                      tx.type === 'income' ? 'text-[#187954] dark:text-[#6EE7B7]' : ''
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatPeso(tx.amount, hideBalances)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {/* FLOATING BOTTOM PILL DOCK (Both Desktop AND Mobile!) */}
      <div className="sticky bottom-4 z-20 flex justify-center px-4 pointer-events-none">
        <nav className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-[#15102A]/[0.1] dark:border-white/[0.12] bg-white/92 dark:bg-[#181529]/92 px-2 py-1.5 shadow-[0_14px_40px_-10px_rgba(21,16,42,0.22)] backdrop-blur-xl">
          {DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeDock === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveDock(item.id);
                  onAction(`Switched dock to ${item.label}`);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#ECEAFE] dark:bg-[#2A234D] text-[#5F5296] dark:text-[#D6D6FF]'
                    : 'text-[#6E6A85] dark:text-[#9D98BA] hover:text-[#141224] dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" weight={active ? 'fill' : 'regular'} />
                {(!isMobile || active) && (
                  <span>{isMobile && item.id === 'bills' ? 'Bills' : item.label}</span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onAction('Opened Quick Entry')}
            className="ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-[#D6D6FF] hover:bg-[#C9C9FC] text-[#34364A] shadow-xs"
            aria-label="New transaction"
          >
            <Plus className="h-4.5 w-4.5" weight="bold" />
          </button>
        </nav>
      </div>
    </div>
  );
};
