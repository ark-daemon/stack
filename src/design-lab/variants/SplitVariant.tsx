import React, {useId, useState} from 'react';
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Check,
  FileText,
  Home,
  Play,
  Plus,
  Repeat,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Target,
  Wallet,
} from '../../components/icons';
import {AccountLogo} from '../../components/AccountLogo';
import {CategoryIcon, StakdMark} from '../../components/CategoryIcon';
import {
  formatPeso,
  LAB_ACCOUNTS,
  LAB_BILLS,
  LAB_NET_WORTH_SERIES,
  LAB_RECEIVABLES,
  LAB_ROUTINES,
  LAB_SUMMARY,
  LAB_TRANSACTIONS,
  type LabVariantProps,
} from '../labData';

const RAIL_ITEMS = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
  {id: 'bills', label: 'Bills & Routines', icon: Repeat},
  {id: 'budget', label: 'Budget', icon: SlidersHorizontal},
  {id: 'goals', label: 'Goals', icon: Target},
  {id: 'insights', label: 'Insights', icon: BarChart3},
  {id: 'categories', label: 'Categories', icon: Tag},
] as const;

const MiniSpark: React.FC = () => {
  const grad = useId();
  const vals = LAB_NET_WORTH_SERIES.map((d) => d.value);
  const min = Math.min(...vals) * 0.97;
  const max = Math.max(...vals) * 1.01;
  const pts = vals.map((v, i) => [
    (i / (vals.length - 1)) * 200,
    46 - ((v - min) / (max - min)) * 36 - 5,
  ]);
  const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox="0 0 200 46" className="w-full h-12 overflow-visible">
      <defs>
        <linearGradient id={grad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5F5296" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#5F5296" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d} L200,46 L0,46 Z`} fill={`url(#${grad})`} />
      <path d={d} fill="none" stroke="#5F5296" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

/**
 * CONCEPT 2: STAKD SPLIT
 * Slim 64px Icon Rail + Always-Glanceable "My Money" Left Live Column (Wallets, Net Worth, optional Safe to Spend) +
 * Calm Fluid Right Activity & Cash Rhythm Workspace (inspired by Linear / Copilot Money precision).
 */
export const SplitVariant: React.FC<LabVariantProps> = ({
  showSafeToSpend,
  hideBalances,
  isMobile,
  onAction,
}) => {
  const [activeNav, setActiveNav] = useState<string>('home');
  const [focusWalletId, setFocusWalletId] = useState<string | null>(null);
  const [paidIds, setPaidIds] = useState<string[]>([]);

  const filteredTx = focusWalletId
    ? LAB_TRANSACTIONS.filter((t) => t.accountId === focusWalletId)
    : LAB_TRANSACTIONS;

  const spendShare = Math.round((LAB_SUMMARY.expensesMonth / LAB_SUMMARY.incomeMonth) * 100);
  const savedShare = 100 - spendShare;

  return (
    <div className={`min-h-full bg-[#F6F6FA] dark:bg-[#0C0B14] text-[#141224] dark:text-[#F4F3FB] flex ${isMobile ? 'flex-col' : 'flex-row'}`}>
      {/* SLIM 64px ICON RAIL (Desktop only) */}
      {!isMobile && (
        <aside className="sticky top-0 h-screen max-h-[820px] w-16 shrink-0 border-r border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#12101D] flex flex-col items-center py-4 justify-between">
          <div className="flex flex-col items-center gap-3">
            <StakdMark className="h-9 w-9" />
            <button
              type="button"
              onClick={() => onAction('Opened Quick Entry')}
              title="New Entry"
              className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D6D6FF] hover:bg-[#C9C9FC] text-[#34364A] shadow-xs"
            >
              <Plus className="h-4.5 w-4.5" weight="bold" />
            </button>
            <div className="my-1 h-px w-7 bg-[#15102A]/[0.07] dark:bg-white/[0.08]" />
            <nav className="flex flex-col items-center gap-1.5">
              {RAIL_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => {
                      setActiveNav(item.id);
                      onAction(`Opened ${item.label}`);
                    }}
                    className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                      active
                        ? 'bg-[#EAE8FD] dark:bg-[#28224A] text-[#5F5296] dark:text-[#D6D6FF]'
                        : 'text-[#76728C] hover:bg-[#F3F2F8] dark:hover:bg-[#1C192E] hover:text-[#141224] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" weight={active ? 'fill' : 'regular'} />
                  </button>
                );
              })}
            </nav>
          </div>

          <button
            type="button"
            title="Settings"
            onClick={() => onAction('Opened Settings')}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#76728C] hover:bg-[#F3F2F8] dark:hover:bg-[#1C192E]"
          >
            <Settings className="h-4.5 w-4.5" />
          </button>
        </aside>
      )}

      {/* SPLIT WORKSPACE: Fixed Live Money Column + Fluid Stream */}
      <div className={`flex-1 flex min-w-0 ${isMobile ? 'flex-col pb-20' : 'flex-row'}`}>
        {/* COLUMN 1: ALWAYS-VISIBLE "MY MONEY" LIVE PANE */}
        <section
          className={`${
            isMobile
              ? 'px-4 pt-4 pb-3 border-b border-[#15102A]/[0.06] dark:border-white/[0.07] bg-white dark:bg-[#14121F]'
              : 'w-[320px] shrink-0 border-r border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#131120] p-5 space-y-5'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isMobile && <StakdMark className="h-7 w-7" />}
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#76728C]">
                  My Money
                </p>
                <p className="font-display text-2xl font-bold tabular-nums">
                  {formatPeso(LAB_SUMMARY.liquidCash, hideBalances)}
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#F1F0FA] dark:bg-[#231F3A] px-2.5 py-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#C4BFFF]">
              Ready Cash
            </span>
          </div>

          {showSafeToSpend && (
            <div className="mt-3 rounded-2xl bg-[#F4F3FE] dark:bg-[#1F1B36] p-3 border border-[#5F5296]/[0.12]">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#C4BFFF]">
                  <Sparkles className="h-3 w-3" />
                  Safe to Spend
                </span>
                <span className="text-[10px] text-[#76728C]">Until Dec 15</span>
              </div>
              <p className="mt-1 font-display text-xl font-bold tabular-nums">
                {formatPeso(LAB_SUMMARY.safeToSpend, hideBalances)}
              </p>
              <p className="text-[11px] text-[#6E6A85] dark:text-[#9D98BA]">
                After {formatPeso(LAB_SUMMARY.billsBeforePayday, hideBalances)} in bills due
              </p>
            </div>
          )}

          {/* Clickable Live Wallets List */}
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#76728C] px-1">
              <span>Wallets (tap to filter)</span>
              {focusWalletId && (
                <button
                  type="button"
                  onClick={() => setFocusWalletId(null)}
                  className="text-[#5F5296] dark:text-[#C4BFFF]"
                >
                  Show all
                </button>
              )}
            </div>
            {LAB_ACCOUNTS.map((acc) => {
              const active = focusWalletId === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => setFocusWalletId(active ? null : acc.id)}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-2xl px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'bg-[#ECEAFE] dark:bg-[#272047] ring-1 ring-[#5F5296]/35'
                      : 'hover:bg-[#F7F7FB] dark:hover:bg-[#1B182C]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AccountLogo name={acc.name} institution={acc.institution} accountType={acc.type} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{acc.name}</p>
                      <p className="text-[10px] text-[#76728C] truncate">{acc.changeLabel}</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold tabular-nums shrink-0">
                    {formatPeso(acc.balance, hideBalances)}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Net Worth Mini Drawer */}
          <div className="mt-4 rounded-2xl border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-[#FAFAFD] dark:bg-[#181528] p-3.5">
            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-[11px] font-medium text-[#76728C]">Total Net Worth</p>
                <p className="font-display text-lg font-bold tabular-nums">
                  {formatPeso(LAB_SUMMARY.netWorth, hideBalances)}
                </p>
              </div>
              <span className="text-[11px] font-semibold text-[#187954] dark:text-[#6EE7B7]">
                {LAB_SUMMARY.netWorthPct}
              </span>
            </div>
            <div className="mt-2">
              <MiniSpark />
            </div>
          </div>

          {/* Owed to You pill */}
          <button
            type="button"
            onClick={() => onAction('Opened Owed to You')}
            className="mt-3 w-full flex items-center justify-between rounded-2xl bg-[#F4F3FE] dark:bg-[#1F1B36] px-3.5 py-2.5 text-xs font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Banknote className="h-4 w-4" />
              <span>2 friends owe you</span>
            </span>
            <span className="tabular-nums font-bold">{formatPeso(1670, hideBalances)}</span>
          </button>
        </section>

        {/* COLUMN 2: FLUID ACTIVITY & CASH RHYTHM WORKSPACE */}
        <main className={`flex-1 min-w-0 ${isMobile ? 'px-4 pt-4 space-y-4' : 'p-6 space-y-5'}`}>
          {/* Header + Quick Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-xl font-bold tracking-tight">
                December Rhythm
              </h1>
              <p className="text-xs text-[#76728C]">
                {LAB_SUMMARY.dateLabel} · {LAB_SUMMARY.paceVsLastMonth}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAction('Opened Check Balance')}
                className="rounded-xl border border-[#15102A]/[0.08] dark:border-white/[0.1] bg-white dark:bg-[#181528] px-3 py-2 text-xs font-semibold hover:border-[#5F5296]/40"
              >
                Check Balance
              </button>
              <button
                type="button"
                onClick={() => onAction('Opened Quick Entry')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D6D6FF] hover:bg-[#C9C9FC] px-3.5 py-2 text-xs font-semibold text-[#34364A]"
              >
                <Plus className="h-3.5 w-3.5" weight="bold" />
                <span>Log Entry</span>
              </button>
            </div>
          </div>

          {/* VISUAL MONTHLY RHYTHM GAUGE (Not Cash Captain's 4 vertical icon rows!) */}
          <div className="rounded-[22px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-xs text-[#76728C]">Kept This Month</p>
                <p className="font-display text-2xl font-bold tabular-nums text-[#187954] dark:text-[#6EE7B7]">
                  +{formatPeso(LAB_SUMMARY.netMonth, hideBalances)}
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div>
                  <span className="text-[#76728C]">In </span>
                  <strong className="tabular-nums">{formatPeso(LAB_SUMMARY.incomeMonth, hideBalances, true)}</strong>
                </div>
                <div>
                  <span className="text-[#76728C]">Out </span>
                  <strong className="tabular-nums text-[#C84050] dark:text-[#F87D8A]">
                    {formatPeso(LAB_SUMMARY.expensesMonth, hideBalances, true)}
                  </strong>
                </div>
                <span className="rounded-full bg-[#ECEAFE] dark:bg-[#272047] px-2.5 py-0.5 font-semibold text-[#5F5296] dark:text-[#D6D6FF]">
                  {savedShare}% kept
                </span>
              </div>
            </div>
            <div className="flex h-3 w-full gap-1 rounded-full overflow-hidden">
              <div
                className="h-full rounded-l-full bg-[#D6D6FF] dark:bg-[#3A3361]"
                style={{width: `${spendShare}%`}}
              />
              <div
                className="h-full rounded-r-full bg-[#5F5296] dark:bg-[#9D94F8]"
                style={{width: `${savedShare}%`}}
              />
            </div>
          </div>

          {/* DUE SOON + 1-TAP ROUTINES HORIZONTAL RAIL */}
          <div className={`grid gap-3 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
            <div className="rounded-[20px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">Bills Due Soon</span>
                <span className="text-[11px] font-semibold text-[#5F5296] dark:text-[#C4BFFF]">Bills & Routines</span>
              </div>
              {LAB_BILLS.slice(0, 2).map((b) => {
                const paid = paidIds.includes(b.id);
                return (
                  <div key={b.id} className="flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className={`font-semibold truncate ${paid ? 'line-through opacity-50' : ''}`}>{b.name}</p>
                      <p className="text-[11px] text-[#76728C]">{b.dueLabel}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPaidIds((p) => (p.includes(b.id) ? p.filter((x) => x !== b.id) : [...p, b.id]));
                        onAction(paid ? `Unmarked ${b.name}` : `Marked ${b.name} paid`);
                      }}
                      className="rounded-full bg-[#F1F0FA] dark:bg-[#231F3A] px-2.5 py-1 text-[11px] font-semibold text-[#5F5296] dark:text-[#D6D6FF]"
                    >
                      {paid ? <Check className="h-3 w-3" /> : formatPeso(b.amount, hideBalances)}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="rounded-[20px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-4 space-y-2">
              <span className="block text-xs font-bold">Quick Routines</span>
              <div className="space-y-1.5">
                {LAB_ROUTINES.slice(0, 2).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onAction(`Logged routine "${r.name}"`)}
                    className="w-full flex items-center justify-between gap-2 rounded-xl bg-[#F8F7FC] dark:bg-[#1A172B] px-3 py-2 text-xs hover:bg-[#EFEBFD] dark:hover:bg-[#252042]"
                  >
                    <span className="font-semibold truncate">{r.name}</span>
                    <span className="inline-flex items-center gap-1.5 text-[#5F5296] dark:text-[#D6D6FF] font-semibold shrink-0">
                      {formatPeso(r.total, hideBalances)}
                      <Play className="h-3 w-3" weight="fill" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* CLEAN GROUPED ACTIVITY STREAM */}
          <div className="rounded-[22px] border border-[#15102A]/[0.07] dark:border-white/[0.08] bg-white dark:bg-[#14121F] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-sm font-bold">
                {focusWalletId
                  ? `Transactions · ${LAB_ACCOUNTS.find((a) => a.id === focusWalletId)?.name}`
                  : 'Latest Activity'}
              </h2>
              <span className="text-[11px] text-[#76728C]">{filteredTx.length} entries</span>
            </div>
            <div className="space-y-1">
              {filteredTx.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 hover:bg-[#F7F7FB] dark:hover:bg-[#1B182C]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F2FA] dark:bg-[#1F1C33] text-[#5F5296] dark:text-[#D6D6FF]">
                      <CategoryIcon icon={tx.categoryIcon} className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold truncate">{tx.merchant}</p>
                        {tx.note && <FileText className="h-3.5 w-3.5 text-[#76728C] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-[#76728C] truncate">
                        {tx.category} · {tx.accountName} · {tx.timeLabel}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-bold tabular-nums ${
                        tx.type === 'income' ? 'text-[#187954] dark:text-[#6EE7B7]' : ''
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatPeso(tx.amount, hideBalances)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>

      {/* MOBILE BOTTOM NAV */}
      {isMobile && (
        <nav className="sticky bottom-0 z-20 flex items-center justify-around border-t border-[#15102A]/[0.08] dark:border-white/[0.08] bg-white/95 dark:bg-[#14121F]/95 px-2 py-2 backdrop-blur-md">
          {[
            {id: 'home', label: 'Home', icon: Home},
            {id: 'activity', label: 'Activity', icon: ArrowLeftRight},
            {id: 'bills', label: 'Bills', icon: Repeat},
            {id: 'insights', label: 'Insights', icon: BarChart3},
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] font-semibold ${
                  activeNav === item.id ? 'text-[#5F5296] dark:text-[#D6D6FF]' : 'text-[#76728C]'
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onAction('Opened Quick Entry')}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D6D6FF] text-[#34364A]"
          >
            <Plus className="h-5 w-5" weight="bold" />
          </button>
        </nav>
      )}
    </div>
  );
};
