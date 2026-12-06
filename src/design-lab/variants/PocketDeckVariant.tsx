import React, {useState} from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  BarChart3,
  ChevronDown,
  Gift,
  Home,
  Play,
  Plus,
  Repeat,
  Settings,
  Sparkles,
  Wallet,
} from '../../components/icons';
import {AccountLogo} from '../../components/AccountLogo';
import {CategoryIcon, StakdMark} from '../../components/CategoryIcon';
import {
  formatPeso,
  LAB_ACCOUNTS,
  LAB_BILLS,
  LAB_RECEIVABLES,
  LAB_ROUTINES,
  LAB_SUMMARY,
  LAB_TRANSACTIONS,
  type LabVariantProps,
} from '../labData';
import {
  ActivityRowCompact,
  CheckBillPill,
  InAppAlertButton,
  InAppPrivacyButton,
  MobileBottomThumbNav,
  SpendPulseBars14d,
} from './round2Shared';

const DESKTOP_TABS = [
  {id: 'home', label: 'Overview', icon: Home},
  {id: 'wallets', label: 'Wallets', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills & Routines', icon: Repeat},
  {id: 'insights', label: 'Plan & Insights', icon: BarChart3},
] as const;

const MOBILE_DOCK = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'wallets', label: 'Wallets', icon: Wallet},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills', icon: Repeat},
] as const;

/**
 * CONCEPT 6: POCKET DECK
 * Responsive refinement of Deck:
 * - Desktop: 5-tab top pill bar (no floating dock), 60/40 bento grid.
 * - Mobile: Compact soft-lilac hero with tappable `4 Wallets` accordion,
 *   1-row horizontal routines, Recent Activity, 14-day pulse below, and floating thumb dock.
 */
export const PocketDeckVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
  onToggleHideBalances,
  initialWalletsExpanded = false,
}) => {
  const [activeNav, setActiveNav] = useState<string>('home');
  const [heroMode, setHeroMode] = useState<'cash' | 'networth'>('cash');
  const [walletsOpen, setWalletsOpen] = useState<boolean>(initialWalletsExpanded);
  const [filterAccountId, setFilterAccountId] = useState<string | null>(null);
  const [paidIds, setPaidIds] = useState<string[]>([]);

  const visibleTx = filterAccountId
    ? LAB_TRANSACTIONS.filter((t) => t.accountId === filterAccountId)
    : LAB_TRANSACTIONS;

  const togglePaid = (id: string, name: string) => {
    setPaidIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      onAction(prev.includes(id) ? `Unmarked ${name}` : `Marked ${name} paid`);
      return next;
    });
  };

  return (
    <div className="min-h-full bg-[#F7F7FB] dark:bg-[#0D0C15] text-[#141224] dark:text-[#F4F3FB] flex flex-col">
      {/* HEADER */}
      <header className="sticky top-0 z-20 border-b border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white/92 dark:bg-[#131120]/92 backdrop-blur-md">
        <div
          className={`mx-auto flex items-center justify-between gap-2 ${
            isMobile ? 'px-3.5 h-13' : 'max-w-[1200px] px-6 h-16'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <StakdMark className={isMobile ? 'h-7 w-7 shrink-0' : 'h-8 w-8 shrink-0'} />
            <div className="min-w-0">
              <span className="font-display text-sm font-bold tracking-tight block leading-tight">
                {isMobile ? `Hey ${LAB_SUMMARY.userName}` : 'stakd'}
              </span>
              {isMobile && (
                <span className="text-[10px] text-[#76728C] block truncate">
                  {LAB_SUMMARY.dateLabel} · {LAB_SUMMARY.spaceName}
                </span>
              )}
            </div>
          </div>

          {!isMobile && (
            <nav className="flex items-center gap-1 rounded-full bg-[#F2F1F8] dark:bg-[#1C192E] p-1">
              {DESKTOP_TABS.map((tab) => {
                const active = activeNav === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(tab.id);
                      onAction(`Switched to ${tab.label}`);
                    }}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white dark:bg-[#2B2447] text-[#5F5296] dark:text-[#D6D6FF] shadow-xs'
                        : 'text-[#6E6A85] dark:text-[#A39EC0] hover:text-[#141224] dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right Header Controls: In-app Privacy Eye ALWAYS visible; + Log Entry only on Desktop */}
          <div className="flex items-center gap-1.5 shrink-0">
            <InAppPrivacyButton hideBalances={hideBalances} onToggle={onToggleHideBalances} />
            <InAppAlertButton onClick={() => onAction('Opened Notifications')} />
            {!isMobile && (
              <>
                <button
                  type="button"
                  onClick={() => onAction('Opened Settings')}
                  aria-label="Settings"
                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#1B182C] text-[#514E66] dark:text-[#C4C0DB]"
                >
                  <Settings className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onAction('Opened New Entry')}
                  className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-full bg-[#D6D6FF] hover:bg-[#C9C9FC] px-4 text-xs font-semibold text-[#34364A]"
                >
                  <Plus className="h-3.5 w-3.5" weight="bold" />
                  <span>Log Entry</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main
        className={`mx-auto w-full flex-1 ${
          isMobile ? 'px-3.5 pt-3 pb-4 space-y-3' : 'max-w-[1200px] px-6 py-6 space-y-5'
        }`}
      >
        {/* TOP ROW: SOFT LILAC HERO (Left) + 14-DAY PULSE ON DESKTOP (Right) */}
        <section className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-12 items-stretch'}`}>
          {/* Soft Lilac Hero Card */}
          <div
            className={`${
              isMobile ? 'p-4 rounded-[24px]' : 'col-span-7 p-6 rounded-[28px]'
            } border border-[#5F5296]/[0.14] dark:border-white/[0.1] bg-gradient-to-br from-[#F3F2FF] via-[#E8E7FF] to-[#D6D6FF] dark:from-[#241E42] dark:via-[#1C1834] dark:to-[#151226] text-[#232436] dark:text-white shadow-[0_12px_30px_-20px_rgba(95,82,150,0.3)] flex flex-col justify-between`}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex rounded-full bg-white/75 dark:bg-white/[0.09] p-0.5 text-[11px] font-semibold border border-[#5F5296]/[0.1]">
                  <button
                    type="button"
                    onClick={() => setHeroMode('cash')}
                    className={`rounded-full px-2.5 py-1 transition-colors ${
                      heroMode === 'cash'
                        ? 'bg-[#D6D6FF] text-[#34364A] shadow-xs'
                        : 'text-[#5A5775] dark:text-white/75'
                    }`}
                  >
                    Ready Cash
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroMode('networth')}
                    className={`rounded-full px-2.5 py-1 transition-colors ${
                      heroMode === 'networth'
                        ? 'bg-[#D6D6FF] text-[#34364A] shadow-xs'
                        : 'text-[#5A5775] dark:text-white/75'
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

              <div className={isMobile ? 'mt-3' : 'mt-4'}>
                <p className="text-[11px] font-medium text-[#54526E] dark:text-white/70">
                  {heroMode === 'cash' ? 'Across 4 liquid accounts' : 'Cash + Investments minus Debt'}
                </p>
                <h1
                  className={`mt-0.5 font-display font-bold tabular-nums tracking-tight text-[#1E1F30] dark:text-white ${
                    isMobile ? 'text-3xl' : 'text-[40px]'
                  }`}
                >
                  {formatPeso(
                    heroMode === 'cash' ? LAB_SUMMARY.liquidCash : LAB_SUMMARY.netWorth,
                    hideBalances
                  )}
                </h1>
              </div>

              {showSafeToSpend && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/78 dark:bg-white/[0.08] border border-[#5F5296]/[0.12] dark:border-white/[0.1] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#5F5296] dark:text-[#D6D6FF]" />
                    <span className="text-[#54526E] dark:text-white/75 truncate">Safe to Spend</span>
                    <strong className="tabular-nums font-bold text-[#1E1F30] dark:text-white">
                      {formatPeso(LAB_SUMMARY.safeToSpend, hideBalances)}
                    </strong>
                  </span>
                  <span className="text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF] shrink-0">
                    until Dec 15 · 9d left
                  </span>
                </div>
              )}
            </div>

            {/* Footer Handle: 4 Wallets Accordion (Collapsed by default on mobile; inline toggle on both!) */}
            <div className="mt-3 pt-2.5 border-t border-[#5F5296]/[0.12] dark:border-white/[0.1]">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={walletsOpen}
                  onClick={() => setWalletsOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/80 dark:bg-white/[0.1] px-3 py-1.5 text-xs font-semibold text-[#34364A] dark:text-white hover:bg-white"
                >
                  <Wallet className="h-3.5 w-3.5 text-[#5F5296] dark:text-[#D6D6FF]" />
                  <span>4 Wallets</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${walletsOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                <div className="flex items-center gap-2">
                  {!isMobile && (
                    <button
                      type="button"
                      onClick={() => onAction('Opened Split Payday')}
                      className="rounded-full bg-white/65 hover:bg-white/90 dark:bg-white/[0.1] px-3 py-1.5 text-xs font-semibold text-[#34364A] dark:text-white"
                    >
                      Split Payday
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onAction('Opened Check balance')}
                    className="rounded-full bg-white/75 hover:bg-white dark:bg-white/[0.12] px-3 py-1.5 text-xs font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                  >
                    Check balance
                  </button>
                </div>
              </div>

              {walletsOpen && (
                <div className="mt-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    {LAB_ACCOUNTS.map((acc) => {
                      const selected = filterAccountId === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => setFilterAccountId(selected ? null : acc.id)}
                          className={`flex items-center justify-between gap-2 rounded-2xl px-2.5 py-2 text-left transition-colors ${
                            selected
                              ? 'bg-white dark:bg-[#2A234D] ring-2 ring-[#5F5296]'
                              : 'bg-white/85 dark:bg-[#19152B] hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <AccountLogo
                              name={acc.name}
                              institution={acc.institution}
                              accountType={acc.type}
                              size="xs"
                            />
                            <span className="text-[11px] font-semibold truncate text-[#141224] dark:text-white">
                              {acc.name.split(' ')[0]}
                            </span>
                          </div>
                          <span className="text-[11px] font-bold tabular-nums shrink-0 text-[#141224] dark:text-white">
                            {formatPeso(acc.balance, hideBalances, isMobile)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {isMobile && (
                    <button
                      type="button"
                      onClick={() => onAction('Opened Split Payday')}
                      className="w-full rounded-xl bg-white/85 dark:bg-white/[0.1] py-2 text-xs font-semibold text-[#34364A] dark:text-white"
                    >
                      Split Payday
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* DESKTOP ONLY RIGHT BENTO: 14-Day Spending Pulse (on mobile this sits below Recent Activity so Recent Activity fits above the fold!) */}
          {!isMobile && (
            <div className="col-span-5 rounded-[28px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#514E66] dark:text-[#C4C0DB]">
                    14-Day Spending Pulse
                  </span>
                  <span className="rounded-full bg-[#E9F8F1] dark:bg-[#143025] px-2.5 py-0.5 text-[11px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                    {LAB_SUMMARY.savingsRate}% saved
                  </span>
                </div>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                  {formatPeso(LAB_SUMMARY.expensesMonth, hideBalances)}
                  <span className="ml-1.5 text-xs font-medium text-[#76728C]">spent in Dec</span>
                </p>
              </div>

              <div className="mt-5">
                <SpendPulseBars14d heightClass="h-28" />
              </div>

              <div className="mt-4 flex items-center justify-between text-xs text-[#76728C] pt-3 border-t border-[#15102A]/[0.06] dark:border-white/[0.06]">
                <span>
                  In{' '}
                  <strong className="text-[#187954] dark:text-[#6EE7B7] tabular-nums">
                    +{formatPeso(LAB_SUMMARY.incomeMonth, hideBalances, true)}
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1 text-[#187954] dark:text-[#6EE7B7] font-semibold">
                  <Gift className="h-3.5 w-3.5" />+{formatPeso(LAB_SUMMARY.cashbackMonth, hideBalances)} cashback
                </span>
              </div>
            </div>
          )}
        </section>

        {/* MOBILE ABOVE-THE-FOLD: 1-Row Horizontal 1-Tap Routines Strip */}
        {isMobile && (
          <section className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#76728C]">
                1-Tap Routines
              </span>
              <button
                type="button"
                onClick={() => onAction('Opened Bills & Routines')}
                className="text-[11px] font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
              >
                Manage
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {LAB_ROUTINES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onAction(`Logged "${r.name}" (${formatPeso(r.total)})`)}
                  className="shrink-0 inline-flex items-center gap-2 rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] pl-2.5 pr-3 py-2"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#EAE8FD] dark:bg-[#29224A] text-[#5F5296] dark:text-[#D6D6FF]">
                    <CategoryIcon icon={r.icon} className="h-3.5 w-3.5" />
                  </span>
                  <div className="text-left">
                    <p className="text-xs font-semibold leading-tight">{r.name}</p>
                    <p className="text-[10px] text-[#76728C] tabular-nums">{formatPeso(r.total, hideBalances)}</p>
                  </div>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A]">
                    <Play className="h-2.5 w-2.5" weight="fill" />
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* MAIN ROW: RECENT ACTIVITY (60% Desktop / Immediate on Mobile) + STACKED ROUTINES & BILLS (40% Desktop) */}
        <section className={`grid gap-4 ${isMobile ? 'grid-cols-1' : 'grid-cols-12 items-start'}`}>
          {/* Recent Activity Card */}
          <div
            className={`${
              isMobile ? 'p-4 rounded-[22px]' : 'col-span-7 p-5 rounded-[26px]'
            } border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F]`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold">
                  {filterAccountId
                    ? `${LAB_ACCOUNTS.find((a) => a.id === filterAccountId)?.name} Activity`
                    : 'Recent Activity'}
                </h2>
                {filterAccountId && (
                  <button
                    type="button"
                    onClick={() => setFilterAccountId(null)}
                    className="text-[11px] font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
                  >
                    Reset
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => onAction('Opened full Transactions')}
                className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
              >
                See all
              </button>
            </div>
            <div className="space-y-0.5">
              {(isMobile ? visibleTx.slice(0, 4) : visibleTx).map((tx) => (
                <ActivityRowCompact
                  key={tx.id}
                  tx={tx}
                  hideBalances={hideBalances}
                  onClick={() => onAction(`Opened ${tx.merchant}`)}
                />
              ))}
            </div>
          </div>

          {/* Desktop Right Column (Routines + Bills & Owed); Mobile shows compact Bills then 14-Day Pulse below */}
          <div className={`${isMobile ? 'space-y-3' : 'col-span-5 space-y-4'}`}>
            {!isMobile && (
              <div className="rounded-[26px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold">1-Tap Routines</h2>
                  <button
                    type="button"
                    onClick={() => onAction('Opened Bills & Routines')}
                    className="text-xs font-semibold text-[#5F5296] dark:text-[#C4BFFF]"
                  >
                    Manage
                  </button>
                </div>
                <div className="space-y-2">
                  {LAB_ROUTINES.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onAction(`Logged "${r.name}" (${formatPeso(r.total)})`)}
                      className="w-full flex items-center justify-between gap-2 rounded-2xl bg-[#F8F7FC] dark:bg-[#1B182E] px-3 py-2.5 hover:bg-[#EFEBFD] dark:hover:bg-[#252042]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAE8FD] dark:bg-[#29224A] text-[#5F5296] dark:text-[#D6D6FF]">
                          <CategoryIcon icon={r.icon} className="h-4 w-4" />
                        </span>
                        <div className="text-left min-w-0">
                          <p className="text-xs font-semibold truncate">{r.name}</p>
                          <p className="text-[11px] text-[#76728C] truncate">
                            {r.subtitle} · {formatPeso(r.total, hideBalances)}
                          </p>
                        </div>
                      </div>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A]">
                        <Play className="h-3 w-3" weight="fill" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="rounded-[24px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold">Upcoming Bills</h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                  <Banknote className="h-3.5 w-3.5" />
                  Owed: {formatPeso(LAB_RECEIVABLES.reduce((s, r) => s + r.amount, 0), hideBalances)}
                </span>
              </div>
              <div className="space-y-2">
                {LAB_BILLS.slice(0, 2).map((b) => {
                  const paid = paidIds.includes(b.id);
                  return (
                    <div
                      key={b.id}
                      className="flex items-center justify-between gap-2 rounded-2xl bg-[#F8F7FC] dark:bg-[#1A172B] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className={`font-semibold truncate ${paid ? 'line-through opacity-50' : ''}`}>
                          {b.name}
                        </p>
                        <p className="text-[10px] text-[#76728C]">
                          {b.dueLabel} · {b.accountName}
                        </p>
                      </div>
                      <CheckBillPill
                        paid={paid}
                        amount={b.amount}
                        hideBalances={hideBalances}
                        onClick={() => togglePaid(b.id, b.name)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {isMobile && (
              <div className="rounded-[22px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#514E66] dark:text-[#C4C0DB]">
                    14-Day Spending Pulse
                  </span>
                  <span className="text-[11px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                    {LAB_SUMMARY.savingsRate}% saved
                  </span>
                </div>
                <SpendPulseBars14d heightClass="h-20" />
              </div>
            )}
          </div>
        </section>
      </main>

      {/* MOBILE FLOATING THUMB DOCK + RIGHT-EDGE LILAC + */}
      {isMobile && (
        <MobileBottomThumbNav
          items={MOBILE_DOCK}
          activeId={activeNav}
          onSelect={(id) => {
            setActiveNav(id);
            onAction(`Switched to ${id}`);
          }}
          onPlus={() => onAction('Opened New Entry')}
          floating={true}
        />
      )}
    </div>
  );
};
